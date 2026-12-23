#!/usr/bin/env bash
set -euo pipefail

# Collect host CPU, memory, disk (real mounts), load average, and top 5 memory
# processes. Appends timestamped entries (text or JSONL) with size rotation.
# Exit codes: 0 healthy, 1 warning, 2 critical.

# Defaults
CPU_WARN=85
MEM_WARN=85
DISK_WARN=80
CPU_CRIT=95
MEM_CRIT=95
DISK_CRIT=95
LOG_FILE="health_log.txt"
MAX_LOG_BYTES=1048576 # 1 MiB
MAX_BACKUPS=5
OUTPUT_JSON=false
QUIET=false

usage() {
  cat <<'EOF'
Usage: system_health.sh [OPTIONS]

Collect host health metrics (CPU, memory, disk, load average, top 5 memory
processes), log a timestamped snapshot with rotation, and emit exit codes
suitable for monitoring systems.

Options:
  --cpu PERCENT            Warning threshold for CPU usage % (default: 85)
  --mem PERCENT            Warning threshold for memory usage % (default: 85)
  --disk PERCENT           Warning threshold for disk usage % (default: 80)
  --crit-cpu PERCENT       Critical threshold for CPU usage % (default: 95)
  --crit-mem PERCENT       Critical threshold for memory usage % (default: 95)
  --crit-disk PERCENT      Critical threshold for disk usage % (default: 95)
  --log-file PATH          Log file path (default: health_log.txt)
  --max-log-bytes BYTES    Rotate log file when size exceeds BYTES (default: 1048576)
  --max-backups COUNT      Number of rotated log backups to keep (default: 5)
  --json                   Output structured JSON instead of plain text
  --quiet                  Suppress stdout (still writes log file and exit code)
  -h, --help               Show this help message and exit

Environment Variables:
  HEALTH_WEBHOOK_URL       Optional Slack/Discord/generic webhook URL. When set
                           and status is warning or critical, sends a POST alert.

Exit Codes:
  0  Healthy
  1  Warning threshold exceeded
  2  Critical threshold exceeded
EOF
}

is_valid_pct() {
  local val="$1"
  [[ "${val}" =~ ^[0-9]+$ ]] && (( val >= 1 && val <= 100 ))
}

is_positive_int() {
  local val="$1"
  [[ "${val}" =~ ^[0-9]+$ ]] && (( val >= 1 ))
}

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/\\r}"
  s="${s//$'\t'/\\t}"
  printf '%s' "${s}"
}

parse_args() {
  while (( $# > 0 )); do
    case "$1" in
      --cpu)
        (( $# >= 2 )) || { echo "Error: --cpu requires a value" >&2; exit 2; }
        is_valid_pct "$2" || { echo "Error: --cpu must be an integer 1..100" >&2; exit 2; }
        CPU_WARN="$2"; shift 2 ;;
      --mem)
        (( $# >= 2 )) || { echo "Error: --mem requires a value" >&2; exit 2; }
        is_valid_pct "$2" || { echo "Error: --mem must be an integer 1..100" >&2; exit 2; }
        MEM_WARN="$2"; shift 2 ;;
      --disk)
        (( $# >= 2 )) || { echo "Error: --disk requires a value" >&2; exit 2; }
        is_valid_pct "$2" || { echo "Error: --disk must be an integer 1..100" >&2; exit 2; }
        DISK_WARN="$2"; shift 2 ;;
      --crit-cpu)
        (( $# >= 2 )) || { echo "Error: --crit-cpu requires a value" >&2; exit 2; }
        is_valid_pct "$2" || { echo "Error: --crit-cpu must be an integer 1..100" >&2; exit 2; }
        CPU_CRIT="$2"; shift 2 ;;
      --crit-mem)
        (( $# >= 2 )) || { echo "Error: --crit-mem requires a value" >&2; exit 2; }
        is_valid_pct "$2" || { echo "Error: --crit-mem must be an integer 1..100" >&2; exit 2; }
        MEM_CRIT="$2"; shift 2 ;;
      --crit-disk)
        (( $# >= 2 )) || { echo "Error: --crit-disk requires a value" >&2; exit 2; }
        is_valid_pct "$2" || { echo "Error: --crit-disk must be an integer 1..100" >&2; exit 2; }
        DISK_CRIT="$2"; shift 2 ;;
      --log-file)
        (( $# >= 2 )) || { echo "Error: --log-file requires a path" >&2; exit 2; }
        LOG_FILE="$2"; shift 2 ;;
      --max-log-bytes)
        (( $# >= 2 )) || { echo "Error: --max-log-bytes requires an integer" >&2; exit 2; }
        is_positive_int "$2" || { echo "Error: --max-log-bytes must be positive" >&2; exit 2; }
        MAX_LOG_BYTES="$2"; shift 2 ;;
      --max-backups)
        (( $# >= 2 )) || { echo "Error: --max-backups requires an integer" >&2; exit 2; }
        is_positive_int "$2" || { echo "Error: --max-backups must be positive" >&2; exit 2; }
        MAX_BACKUPS="$2"; shift 2 ;;
      --json)
        OUTPUT_JSON=true; shift ;;
      --quiet)
        QUIET=true; shift ;;
      -h|--help)
        usage; exit 0 ;;
      *)
        echo "Error: Unknown option '$1'. Use --help for usage." >&2
        exit 2 ;;
    esac
  done
}

# Rotate log file when it exceeds MAX_LOG_BYTES
rotate_log_if_needed() {
  local file="$1"
  [[ -f "${file}" ]] || return 0

  local size
  size=$(wc -c < "${file}")
  size="${size//[[:space:]]/}"

  if (( size >= MAX_LOG_BYTES )); then
    local i
    for (( i = MAX_BACKUPS - 1; i >= 1; i-- )); do
      if [[ -f "${file}.${i}" ]]; then
        mv -f "${file}.${i}" "${file}.$((i + 1))"
      fi
    done
    mv -f "${file}" "${file}.1"
    : > "${file}"
  fi
}

# Sample /proc/stat twice over 0.2s for an accurate instantaneous CPU usage %
get_cpu_usage_pct() {
  if [[ -r /proc/stat ]]; then
    local _ u1 n1 s1 i1 w1 q1 sq1 st1
    local u2 n2 s2 i2 w2 q2 sq2 st2
    read -r _ u1 n1 s1 i1 w1 q1 sq1 st1 _ < /proc/stat
    sleep 0.2
    read -r _ u2 n2 s2 i2 w2 q2 sq2 st2 _ < /proc/stat

    local idle1=$(( i1 + w1 ))
    local idle2=$(( i2 + w2 ))
    local total1=$(( u1 + n1 + s1 + i1 + w1 + q1 + sq1 + st1 ))
    local total2=$(( u2 + n2 + s2 + i2 + w2 + q2 + sq2 + st2 ))
    local total_diff=$(( total2 - total1 ))
    local idle_diff=$(( idle2 - idle1 ))

    if (( total_diff > 0 )); then
      awk -v t="${total_diff}" -v id="${idle_diff}" \
        'BEGIN { printf "%.1f", ((t - id) * 100.0) / t }'
      return 0
    fi
  fi
  printf '0.0'
}

# Read memory utilization % from /proc/meminfo (uses MemAvailable when present)
get_mem_info() {
  local total_kb=0 avail_kb=0 used_kb=0 pct="0.0"
  if [[ -r /proc/meminfo ]]; then
    total_kb=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
    avail_kb=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
    if [[ -z "${avail_kb}" ]]; then
      avail_kb=$(awk '/^MemFree:/ {print $2}' /proc/meminfo)
    fi
    if [[ -n "${total_kb}" ]] && (( total_kb > 0 )); then
      used_kb=$(( total_kb - avail_kb ))
      pct=$(awk -v u="${used_kb}" -v t="${total_kb}" 'BEGIN { printf "%.1f", (u * 100.0) / t }')
    fi
  fi
  printf '%s %s %s' "${total_kb:-0}" "${used_kb:-0}" "${pct}"
}

get_load_average() {
  if [[ -r /proc/loadavg ]]; then
    awk '{print $1, $2, $3}' /proc/loadavg
  else
    printf '0.00 0.00 0.00'
  fi
}

send_webhook_alert() {
  local webhook_url="${HEALTH_WEBHOOK_URL:-}"
  local status_label="$1"
  local host="$2"
  local summary="$3"

  [[ -n "${webhook_url}" ]] || return 0
  command -v curl >/dev/null 2>&1 || return 0

  local payload
  payload=$(printf '{"text":"[%s] Host %s: %s"}' \
    "$(json_escape "${status_label}")" \
    "$(json_escape "${host}")" \
    "$(json_escape "${summary}")")

  curl -fsS --max-time 5 -X POST \
    -H "Content-Type: application/json" \
    -d "${payload}" \
    "${webhook_url}" >/dev/null 2>&1 || true
}

main() {
  parse_args "$@"

  local timestamp hostname_val cpu_pct mem_total_kb mem_used_kb mem_pct
  local load1 load5 load15
  local -a warnings=()
  local -a criticals=()
  local -a disk_entries=()
  local -a disk_json_entries=()
  local -a proc_entries=()
  local -a proc_json_entries=()
  local exit_code=0

  timestamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  hostname_val=$(hostname 2>/dev/null || printf 'unknown')
  cpu_pct=$(get_cpu_usage_pct)
  read -r mem_total_kb mem_used_kb mem_pct <<< "$(get_mem_info)"
  read -r load1 load5 load15 <<< "$(get_load_average)"

  local cpu_int mem_int
  cpu_int=${cpu_pct%.*}
  mem_int=${mem_pct%.*}

  if (( cpu_int >= CPU_CRIT )); then
    criticals+=("CPU usage ${cpu_pct}% >= critical threshold ${CPU_CRIT}%")
    exit_code=2
  elif (( cpu_int >= CPU_WARN )); then
    warnings+=("CPU usage ${cpu_pct}% >= warning threshold ${CPU_WARN}%")
    (( exit_code < 1 )) && exit_code=1
  fi

  if (( mem_int >= MEM_CRIT )); then
    criticals+=("Memory usage ${mem_pct}% >= critical threshold ${MEM_CRIT}%")
    exit_code=2
  elif (( mem_int >= MEM_WARN )); then
    warnings+=("Memory usage ${mem_pct}% >= warning threshold ${MEM_WARN}%")
    (( exit_code < 1 )) && exit_code=1
  fi

  # Disk usage across all real mounted filesystems
  local fs_name fs_type fs_size fs_used fs_avail fs_pct fs_mount pct_num
  while read -r fs_name fs_type fs_size fs_used fs_avail fs_pct fs_mount; do
    pct_num="${fs_pct%\%}"
    [[ "${pct_num}" =~ ^[0-9]+$ ]] || continue

    disk_entries+=("${fs_mount} (${fs_type}): ${fs_pct} used (${fs_used}/${fs_size} KB, avail ${fs_avail} KB)")
    disk_json_entries+=("$(printf '{"filesystem":"%s","type":"%s","mount":"%s","sizeKb":%s,"usedKb":%s,"availKb":%s,"usedPct":%s}' \
      "$(json_escape "${fs_name}")" \
      "$(json_escape "${fs_type}")" \
      "$(json_escape "${fs_mount}")" \
      "${fs_size}" "${fs_used}" "${fs_avail}" "${pct_num}")")

    if (( pct_num >= DISK_CRIT )); then
      criticals+=("Disk ${fs_mount} usage ${pct_num}% >= critical threshold ${DISK_CRIT}%")
      exit_code=2
    elif (( pct_num >= DISK_WARN )); then
      warnings+=("Disk ${fs_mount} usage ${pct_num}% >= warning threshold ${DISK_WARN}%")
      (( exit_code < 1 )) && exit_code=1
    fi
  done < <(df -PT -x tmpfs -x devtmpfs -x squashfs -x proc -x sysfs 2>/dev/null | tail -n +2 || true)

  # Top 5 processes by memory
  local pid user pmem pcpu comm
  while read -r pid user pmem pcpu comm; do
    [[ -n "${pid}" ]] || continue
    proc_entries+=("PID ${pid} (${user}) MEM=${pmem}% CPU=${pcpu}% CMD=${comm}")
    proc_json_entries+=("$(printf '{"pid":%s,"user":"%s","memPct":%s,"cpuPct":%s,"command":"%s"}' \
      "${pid}" \
      "$(json_escape "${user}")" \
      "${pmem}" "${pcpu}" \
      "$(json_escape "${comm}")")")
  done < <(ps -eo pid=,user=,%mem=,%cpu=,comm= --sort=-%mem 2>/dev/null | head -n 5 || true)

  local status_label="healthy"
  if (( exit_code == 2 )); then
    status_label="critical"
  elif (( exit_code == 1 )); then
    status_label="warning"
  fi

  local rendered_output=""
  if [[ "${OUTPUT_JSON}" == "true" ]]; then
    local disks_json="[]" procs_json="[]" warns_json="[]" crits_json="[]"
    if (( ${#disk_json_entries[@]} > 0 )); then
      local IFS=","
      disks_json="[${disk_json_entries[*]}]"
    fi
    if (( ${#proc_json_entries[@]} > 0 )); then
      local IFS=","
      procs_json="[${proc_json_entries[*]}]"
    fi
    if (( ${#warnings[@]} > 0 )); then
      local -a w_quoted=()
      local msg
      for msg in "${warnings[@]}"; do
        w_quoted+=("\"$(json_escape "${msg}")\"")
      done
      local IFS=","
      warns_json="[${w_quoted[*]}]"
    fi
    if (( ${#criticals[@]} > 0 )); then
      local -a c_quoted=()
      local msg
      for msg in "${criticals[@]}"; do
        c_quoted+=("\"$(json_escape "${msg}")\"")
      done
      local IFS=","
      crits_json="[${c_quoted[*]}]"
    fi

    rendered_output=$(printf '{"timestamp":"%s","hostname":"%s","status":"%s","exitCode":%d,"cpuPct":%s,"memory":{"totalKb":%s,"usedKb":%s,"usedPct":%s},"loadAverage":{"m1":%s,"m5":%s,"m15":%s},"thresholds":{"cpuWarn":%d,"memWarn":%d,"diskWarn":%d,"cpuCrit":%d,"memCrit":%d,"diskCrit":%d},"disks":%s,"topProcessesByMemory":%s,"warnings":%s,"criticals":%s}' \
      "$(json_escape "${timestamp}")" \
      "$(json_escape "${hostname_val}")" \
      "${status_label}" \
      "${exit_code}" \
      "${cpu_pct}" \
      "${mem_total_kb}" "${mem_used_kb}" "${mem_pct}" \
      "${load1}" "${load5}" "${load15}" \
      "${CPU_WARN}" "${MEM_WARN}" "${DISK_WARN}" \
      "${CPU_CRIT}" "${MEM_CRIT}" "${DISK_CRIT}" \
      "${disks_json}" \
      "${procs_json}" \
      "${warns_json}" \
      "${crits_json}")
  else
    local mem_total_mb mem_used_mb
    mem_total_mb=$(awk -v t="${mem_total_kb}" 'BEGIN { printf "%.1f", t / 1024.0 }')
    mem_used_mb=$(awk -v u="${mem_used_kb}" 'BEGIN { printf "%.1f", u / 1024.0 }')

    local -a lines=()
    lines+=("[${timestamp}] HOST=${hostname_val} STATUS=${status_label^^} CPU=${cpu_pct}% MEM=${mem_pct}% (${mem_used_mb}/${mem_total_mb} MiB) LOAD=${load1},${load5},${load15}")
    lines+=("  Disks:")
    local item
    for item in "${disk_entries[@]}"; do
      lines+=("    - ${item}")
    done
    lines+=("  Top 5 Processes by Memory:")
    for item in "${proc_entries[@]}"; do
      lines+=("    - ${item}")
    done
    if (( ${#warnings[@]} > 0 )); then
      for item in "${warnings[@]}"; do
        lines+=("  [WARNING] ${item}")
      done
    fi
    if (( ${#criticals[@]} > 0 )); then
      for item in "${criticals[@]}"; do
        lines+=("  [CRITICAL] ${item}")
      done
    fi
    rendered_output=$(printf '%s\n' "${lines[@]}")
  fi

  # Ensure log directory exists and rotate before appending
  local log_dir
  log_dir=$(dirname "${LOG_FILE}")
  mkdir -p "${log_dir}"
  rotate_log_if_needed "${LOG_FILE}"
  printf '%s\n' "${rendered_output}" >> "${LOG_FILE}"

  if [[ "${QUIET}" != "true" ]]; then
    printf '%s\n' "${rendered_output}"
  fi

  # Send optional webhook notification on warning/critical states
  if (( exit_code > 0 )); then
    local alert_summary=""
    if (( ${#criticals[@]} > 0 )); then
      alert_summary="${criticals[0]}"
    elif (( ${#warnings[@]} > 0 )); then
      alert_summary="${warnings[0]}"
    fi
    send_webhook_alert "${status_label^^}" "${hostname_val}" "${alert_summary}"
  fi

  exit "${exit_code}"
}

main "$@"
