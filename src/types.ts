export interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  service: string;
  env: string;
  version: string;
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  durationMs?: number;
  error?: string;
}

export interface RouteMetric {
  method: string;
  route: string;
  statusCode: string;
  count: number;
}

export interface MetricsSnapshot {
  totalRequests: number;
  totalErrors: number;
  serverErrors: number;
  clientErrors: number;
  avgLatencyMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  byRoute: RouteMetric[];
  memoryRssBytes: number;
  heapUsedBytes: number;
  uptimeSeconds: number;
}

export interface TimeSeriesPoint {
  time: string;
  ts: number;
  requestsPerSec: number;
  errorRatePct: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  cpuPct: number;
  memPct: number;
  heapMb: number;
  rssMb: number;
  limitMb: number;
}

export interface AlertRule {
  name: string;
  severity: 'warning' | 'critical';
  forDuration: string;
  expr: string;
  firing: boolean;
  rationale: string;
}

export interface HostInfo {
  hostname: string;
  platform: string;
  cpus: number;
  loadAverage: { m1: number; m5: number; m15: number };
  memoryTotalMb: number;
  memoryUsedMb: number;
  memoryUsedPct: number;
  uptimeSeconds: number;
}

export interface ObservabilitySnapshot {
  snapshot: MetricsSnapshot;
  prometheusRaw: string;
  history: TimeSeriesPoint[];
  logs: LogEntry[];
  host: HostInfo;
  alerts: AlertRule[];
}

export interface RepoFileEntry {
  path: string;
  name: string;
  type: 'file' | 'directory';
  size?: number;
  category: string;
}

export interface RepoTreeResponse {
  count: number;
  totalBytes: number;
  files: RepoFileEntry[];
}

export interface HealthScriptDisk {
  filesystem: string;
  type: string;
  mount: string;
  sizeKb: number;
  usedKb: number;
  availKb: number;
  usedPct: number;
}

export interface HealthScriptProcess {
  pid: number;
  user: string;
  memPct: number;
  cpuPct: number;
  command: string;
}

export interface HealthScriptParsed {
  timestamp: string;
  hostname: string;
  status: 'healthy' | 'warning' | 'critical';
  exitCode: number;
  cpuPct: number;
  memory: { totalKb: number; usedKb: number; usedPct: number };
  loadAverage: { m1: number; m5: number; m15: number };
  thresholds: {
    cpuWarn: number;
    memWarn: number;
    diskWarn: number;
    cpuCrit: number;
    memCrit: number;
    diskCrit: number;
  };
  disks: HealthScriptDisk[];
  topProcessesByMemory: HealthScriptProcess[];
  warnings: string[];
  criticals: string[];
}

export interface HealthScriptResult {
  command: string;
  exitCode: number;
  mode: 'json' | 'text' | 'help';
  stdout: string;
  stderr: string;
  parsed: HealthScriptParsed | null;
}

export type NavSection =
  | 'overview'
  | 'service'
  | 'observability'
  | 'repository'
  | 'health'
  | 'runbooks';
