# DevOps Engineer Assessment — End-to-End Python FastAPI Delivery

A production-grade reference implementation taking a containerized **Python 3.12 FastAPI** web service from source code through CI/CD with security gates, AWS Terraform IaC, hardened Kubernetes manifests, a 6-component Prometheus/Grafana/Loki/Alloy/Node Exporter/cAdvisor observability stack, and Linux automation.

The deployable Python service lives in `service/` and is built by the root `Dockerfile`.

---

## Architecture Diagram

### CI/CD, Registry, EC2 & Kubernetes Delivery Flow

```text
  Developer PR / Push to main
             │
             ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │  GitHub Actions CI (.github/workflows/ci.yml)                       │
  │  1. Ruff lint/format + pytest + coverage.xml artifact               │
  │  2. Hadolint (Dockerfile) + ShellCheck (scripts/*.sh, k8s/*.sh)     │
  │  3. terraform fmt/validate + kubectl kustomize + kubeconform        │
  │  4. Docker Buildx build + Trivy scan (fails on CRITICAL) + SARIF    │
  └──────────────────────────┬──────────────────────────────────────────┘
                             │ (on merge to main / v*.*.* tag)
                             ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │  GitHub Actions CD (.github/workflows/cd.yml)                       │
  │  • Multi-arch Buildx (linux/amd64, linux/arm64) + GHA layer cache   │
  │  • Tags: <semver>-sha-<short>, sha-<short>, <semver>, <major.minor> │
  │  • Push to GHCR (and optional ECR mirror via GitHub OIDC)           │
  │  • Cosign keyless image signing + SPDX SBOM generation (Syft)       │
  └───────────────┬───────────────────────────────────┬─────────────────┘
                  │                                   │
                  ▼                                   ▼
  ┌─────────────────────────────────┐  ┌────────────────────────────────┐
  │ AWS EC2 (Terraform + SSM)       │  │ Kubernetes (Kustomize)         │
  │ • Default VPC + minimal SG      │  │ • 2–3 replicas, RollingUpdate  │
  │ • No SSH port 22 (SSM only)     │  │   (maxSurge: 1, maxUnavail: 0) │
  │ • Least-privilege IAM profile   │  │ • Non-root 10001 + readOnlyFS  │
  │ • Smoke test /health            │  │ • HPA (CPU 70%) + PDB          │
  │ • Auto-rollback on failure      │  │ • ConfigMap + external Secrets │
  │ • Logs → CloudWatch (retention) │  │ • Probes on /health            │
  └─────────────────────────────────┘  └────────────────────────────────┘
```

### Observability Data Flow (Local Compose Stack)

```text
  [Host / Kernel] ──► Node Exporter (:9100) ──┐
  [Docker Engine] ──► cAdvisor (:8080)      ──┼──(scrape)──► Prometheus (:9090, 15d)
  [FastAPI App]   ──► GET /metrics (:8080)  ──┘                  │ (alerts.yml)
        │                                                        ▼
        └──(JSON stdout)──► Grafana Alloy ──(parse + label)──► Grafana
                              (docker.sock)    (low cardinality) (127.0.0.1:3000)
                                   │                             ▲
                                   └──(push)──► Loki (:3100, 7d) ┘
```

---

## Repository Layout

| Path | Deliverable |
| --- | --- |
| `service/` | Standalone Python 3.12 **FastAPI** microservice (`/`, `/health`, `/metrics`), structured JSON stdout logs, graceful `SIGTERM` shutdown, Ruff, `pytest` + coverage |
| `Dockerfile`, `.dockerignore` | Multi-stage `python:3.12.16-slim-bookworm` build (non-root UID `10001`), isolated venv, OCI labels, stdlib `urllib` `HEALTHCHECK` |
| `docker-compose.yml` | Local app runtime on `:8080` with healthcheck, restart policy, resource limits, read-only rootfs |
| `docker-compose.monitoring.yml` | All 6 observability services (Prometheus, Grafana, Loki, Alloy, Node Exporter, cAdvisor), pinned versions, only Grafana exposed |
| `.github/workflows/ci.yml`, `cd.yml` | PR quality/security gates (`ruff`, `pytest`, `hadolint`, `shellcheck`, `trivy`) and `main` multi-arch OIDC/SSM deploy with auto-rollback, Cosign, and SBOM |
| `.github/WORKFLOW_SECRETS.md` | Required GitHub Actions variables, secrets, and AWS OIDC IAM trust policy |
| `terraform/` | Parameterized EC2/SG/IAM/CloudWatch IaC for `staging` & `production`, S3 + DynamoDB state backend bootstrap |
| `k8s/` | Kustomize `base/` + `staging`/`production` overlays, Deployment, Service, Ingress, HPA, PDB, ConfigMap, Secret template, `rollout-demo.sh` |
| `observability/` | Prometheus scrape & 5 alert rules, Loki 7d retention config, Alloy JSON pipeline, Grafana datasources & 3 JSON dashboards, bonus Alertmanager |
| `scripts/` | `system_health.sh` (CPU/mem/disk/load/top 5, `--json`, thresholds, rotation, exit codes, optional webhook), systemd service/timer, cron entry |

---

## 1. Prerequisites & Local Quick Start

### Prerequisites
- Docker Engine `>= 24` with Docker Compose v2 (`docker compose`)
- Python `>= 3.11` (3.12 recommended for local virtual environment & tests)
- Bash `>= 5` (for `scripts/system_health.sh`)
- Optional for full verification: `terraform >= 1.7`, `kubectl`, `kind`/`minikube`/`k3d`, `hadolint`, `shellcheck`, `trivy`

### Start the App & Full Observability Stack

```bash
# 1. Configure environment variables (NEVER commit .env)
cp .env.example .env
# Edit .env and replace GF_SECURITY_ADMIN_PASSWORD with a strong password.

# 2. Build and launch the FastAPI container on http://localhost:8080
docker compose up -d --build

# 3. Verify endpoints
curl -s http://localhost:8080/
# {"message":"Hello from DevOps Task!","status":"running","version":"1.0.0"}

curl -s http://localhost:8080/health
curl -s http://localhost:8080/metrics | head -n 25

# 4. Launch all 6 observability components (Prometheus, Grafana, Loki, Alloy, Node Exporter, cAdvisor)
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d
```

### Accessing Grafana & Dashboards
- Open **http://127.0.0.1:3000** (bound to loopback only; no other monitoring service exposes a host port).
- Log in with `GF_SECURITY_ADMIN_USER` / `GF_SECURITY_ADMIN_PASSWORD` from `.env`.
- Navigate to **Dashboards → DevOps Assessment**. Three provisioned-as-code dashboards are loaded automatically:
  1. **Application Overview & Logs** (`application.json`) — request rate, 4xx/5xx error rate, p50/p95/p99 latency, and a side-by-side **Loki structured logs panel**.
  2. **Host Infrastructure (Node Exporter)** (`host.json`) — CPU, memory, disk usage per mount, and network RX/TX.
  3. **Containers (cAdvisor)** (`containers.json`) — per-container CPU cores, memory working set, and memory % of configured limit.

### Final Container Image Size Comparison

Expected image sizes measured via `docker images devops-task-service` (multi-stage build with isolated `/opt/venv` on `python:3.12.16-slim-bookworm`):

| Base Image | Approximate Size | Trade-off |
| --- | --- | --- |
| `python:3.12` (full Debian) | ~1.0 GB | Includes compilers & build tools, huge attack surface |
| `python:3.12.9-alpine3.21` | ~110 MB | Smallest, but musl libc often compiles Rust/C wheels slowly in multi-arch builds |
| **`python:3.12.16-slim-bookworm` (multi-stage)** | **227 MB disk / 54.7 MB compressed** | **Small runtime, prebuilt manylinux wheels for `amd64`/`arm64`, non-root UID `10001`** |

> Measured locally with `docker build -t devops-task-service:1.0.0 . && docker images devops-task-service:1.0.0` (`ID: 05bc52de6283`, `DISK USAGE: 227MB`, `CONTENT SIZE: 54.7MB`).
> To pin base image digests immutably in CI:
> `docker buildx imagetools inspect python:3.12.16-slim-bookworm --format '{{json .Manifest.Digest}}'`

---

## 2. Running Tests, Health Script, Terraform & Kubernetes

### Unit Tests, Linting & Coverage (`service/`)

```bash
cd service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt

# Lint & format check
ruff check app tests
ruff format --check app tests

# Run pytest suite with coverage
pytest --cov=app --cov-report=term-missing --cov-report=xml:coverage.xml

# Run locally
APP_ENV=local LOG_LEVEL=INFO PORT=8080 python -m app.main
```

### Linux Health Monitoring Script (`scripts/system_health.sh`)

```bash
chmod +x scripts/system_health.sh
./scripts/system_health.sh --help
./scripts/system_health.sh --cpu 85 --mem 85 --disk 80
./scripts/system_health.sh --json --log-file /tmp/health_log.txt

# Exit codes: 0 = healthy, 1 = warning, 2 = critical
echo $?

# Static analysis check
shellcheck --severity=warning scripts/*.sh k8s/*.sh

# Scheduling (every 5 minutes) — choose systemd timer OR cron:
# Option A: systemd timer
sudo cp scripts/systemd/system-health.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now system-health.timer

# Option B: cron
sudo cp scripts/cron/system-health.cron /etc/cron.d/system-health
```

### Terraform (AWS Staging & Production)

```bash
# 1. One-time remote state bootstrap (encrypted S3 + DynamoDB lock table)
cd terraform/bootstrap
terraform init
terraform apply -var="state_bucket_name=<YOUR_UNIQUE_BUCKET>"

# 2. Deploy staging (uses the same code with staging.tfvars)
cd ..
cp environments/staging.backend.hcl.example environments/staging.backend.hcl
# Edit bucket name inside staging.backend.hcl
terraform init -backend-config=environments/staging.backend.hcl
terraform plan -var-file=environments/staging.tfvars
terraform apply -var-file=environments/staging.tfvars

# 3. Always destroy temporary assessment resources when finished
terraform destroy -var-file=environments/staging.tfvars
```

To provision `production`, run `terraform init -reconfigure -backend-config=environments/production.backend.hcl` and `-var-file=environments/production.tfvars`.

### Kubernetes (Local `kind` / `minikube` / `k3d`)

```bash
# Build & load local image into kind (adjust for minikube/k3d)
docker build -t devops-task-service:1.0.0 .
kind load docker-image devops-task-service:1.0.0

# Create namespace and deploy staging overlay
kubectl apply -k k8s/overlays/staging

# Optional: create runtime secret (never commit real secret values)
kubectl -n devops-task create secret generic devops-task-secrets \
  --from-literal=API_AUTH_TOKEN="$(openssl rand -hex 24)"

# Verify rollout and access without an Ingress controller
kubectl -n devops-task get all,hpa,pdb
kubectl -n devops-task port-forward svc/devops-task-service 8080:80
curl http://localhost:8080/health

# Demonstrate zero-downtime rolling update and instant rollback
chmod +x k8s/rollout-demo.sh
./k8s/rollout-demo.sh devops-task-service:1.1.0
```

#### Recorded Rollout & Rollback Output (`kind`, `devops-assessment` cluster)

```text
$ kubectl apply -k k8s/overlays/staging
namespace/devops-task created
serviceaccount/devops-task-sa created
configmap/devops-task-config created
service/devops-task-service created
deployment.apps/devops-task-app created
poddisruptionbudget.policy/devops-task-pdb created
horizontalpodautoscaler.autoscaling/devops-task-hpa created
ingress.networking.k8s.io/devops-task-ingress created

$ ./k8s/rollout-demo.sh devops-task-service:1.1.0
=== Current rollout state ===
NAME                               READY   STATUS    RESTARTS   AGE    IP           NODE                              NOMINATED NODE   READINESS GATES
devops-task-app-7cbbd5dbbc-lnmgc   1/1     Running   0          109s   10.244.0.7   devops-assessment-control-plane   <none>           <none>
devops-task-app-7cbbd5dbbc-w72x2   1/1     Running   0          100s   10.244.0.8   devops-assessment-control-plane   <none>           <none>
deployment.apps/devops-task-app
REVISION  CHANGE-CAUSE
1         <none>
2         <none>

=== Triggering zero-downtime rolling update to devops-task-service:1.1.0 ===
deployment.apps/devops-task-app image updated
Waiting for deployment "devops-task-app" rollout to finish: 1 out of 2 new replicas have been updated...
Waiting for deployment "devops-task-app" rollout to finish: 1 old replicas are pending termination...
deployment "devops-task-app" successfully rolled out

=== Updated rollout history ===
deployment.apps/devops-task-app
REVISION  CHANGE-CAUSE
1         <none>
2         <none>
3         <none>

=== Rolling back to previous revision ===
deployment.apps/devops-task-app rolled back
Waiting for deployment "devops-task-app" rollout to finish: 1 out of 2 new replicas have been updated...
Waiting for deployment "devops-task-app" rollout to finish: 1 old replicas are pending termination...
deployment "devops-task-app" successfully rolled out

=== Final pod state ===
NAME                               READY   STATUS        RESTARTS   AGE   IP            NODE                              NOMINATED NODE   READINESS GATES
devops-task-app-75d5896754-h7czw   1/1     Terminating   0          26s   10.244.0.9    devops-assessment-control-plane   <none>           <none>
devops-task-app-7cbbd5dbbc-pzxgn   1/1     Running       0          12s   10.244.0.11   devops-assessment-control-plane   <none>           <none>
devops-task-app-7cbbd5dbbc-wqzpf   1/1     Running       0          7s    10.244.0.12   devops-assessment-control-plane   <none>           <none>
```

#### What Changes for Production on Amazon EKS
| Concern | Local (`kind`/`k3d`) | Production (`Amazon EKS`) |
| --- | --- | --- |
| Ingress | `ingress-nginx` + `port-forward` | AWS Load Balancer Controller (ALB Ingress) + ACM TLS + Route 53 + WAF |
| Secrets | Manual `kubectl create secret` | External Secrets Operator (ESO) syncing from AWS Secrets Manager / SSM Parameter Store |
| Node Scaling | Single fixed node | Karpenter or Cluster Autoscaler across 3 Availability Zones |
| Workload IAM | Static / none (`automountServiceAccountToken: false`) | IRSA (IAM Roles for Service Accounts) or EKS Pod Identity with scoped IAM policies |
| Observability | Local Compose stack | `kube-prometheus-stack` + Loki distributed + Alloy DaemonSet + AMP/AMG |

---

## 3. Observability Details

### Host Mounts & Privileges Justification
| Service | Mount / Privilege | Why It Is Required |
| --- | --- | --- |
| `node-exporter` | `/proc:/host/proc:ro`, `/sys:/host/sys:ro`, `/:/rootfs:ro`, `pid: host` | Reads host kernel CPU, memory, disk, and network counters (strictly read-only). |
| `cadvisor` | `/:/rootfs:ro`, `/var/run:ro`, `/sys:ro`, `/var/lib/docker:ro`, `/dev/disk:ro`, `/dev/kmsg:ro`, `cap_add: [SYS_ADMIN]` | Collects kernel cgroup accounting per container (including memory working set vs. limit). `privileged: true` is avoided by granting only `SYS_ADMIN` and keeping all mounts read-only. |
| `alloy` | `/var/run/docker.sock:ro`, `/var/lib/docker/containers:ro` | Discovers running containers via labels and tails JSON stdout logs (read-only). |

### Alerting Rules & Threshold Rationale (`observability/prometheus/alerts.yml`)
| Alert | Condition | `for` | Severity | Why This Threshold & Duration |
| --- | --- | --- | --- | --- |
| `AppInstanceDown` | `up{job="devops-app"} == 0` | `1m` | `critical` | Catches real outages rapidly while absorbing a single transient scrape drop. |
| `AppHighErrorRate` | 5xx ratio `> 5%` over `5m` | `2m` | `warning` | Prevents alert fatigue from isolated errors; `2m` confirms sustained user impact. |
| `AppHighLatencyP95` | p95 duration `> 0.5s` over `5m` | `5m` | `warning` | Protects a 500ms latency SLO while absorbing brief startup/GC pauses. |
| `HostDiskUsageHigh` | Real FS usage `> 80%` | `5m` | `warning` | Gives operational runway to prune images/logs before disk exhaustion stops Docker. |
| `ContainerMemoryNearLimit` | Working set `> 85%` of limit | `3m` | `critical` | Leaves 15% headroom before the Linux OOM killer terminates the container. |

### Grafana Dashboard Screenshots

#### Application Overview & Logs (Prometheus + Loki)
![Application Dashboard](docs/screenshots/application.png)

#### Host Infrastructure (Node Exporter)
![Host Dashboard](docs/screenshots/host.png)

#### Containers (cAdvisor)
![Containers Dashboard](docs/screenshots/containers.png)

### Walkthrough: *"An error spike appears on the Application dashboard. How do you find the cause using these tools?"*

1. **Scope the spike in Metrics (Application Dashboard):** Confirm whether the spike is 4xx (client/caller regression or bad route) or 5xx (server fault), check whether it correlates with a request-rate surge or latency jump (p95/p99), and note the exact time window.
2. **Narrow logs in the side-by-side Loki Panel:** Select the spike time range directly on the graph (syncs the Loki panel) and filter:
   ```logql
   {service="devops-task-app", level="error"} | json
   ```
   Group by normalized `path` and inspect `statusCode`, `durationMs`, `requestId`, and `error` messages.
3. **Rule out infrastructure saturation:** Switch to **Containers (cAdvisor)** and **Host (Node Exporter)** for the same timestamp to verify whether the container hit its memory limit (OOM restarts), CPU throttling, or host disk exhaustion.
4. **Correlate with recent deployments:** Check the `version` field in the structured JSON logs (and GitHub Actions CD run history). If errors started immediately after a new image tag rolled out, roll back (`kubectl rollout undo` or SSM `previous_image`) before deep-diving into code.

---

## 4. Design Decisions

- **Python 3.12 Slim Multi-Stage vs. Alpine vs. Full Debian:** Chose `python:3.12.16-slim-bookworm` with an isolated `/opt/venv` built in Stage 1 (`227 MB` disk usage / `54.7 MB` compressed content size, non-root UID `10001`). Prebuilt manylinux wheels for `pydantic-core` avoid slow Rust compilation under QEMU on `linux/arm64` CI builds, and `HEALTHCHECK` runs stdlib `urllib.request` without needing `curl` or `wget`.
- **EC2 vs. ECS vs. EKS:** Single Free Tier-eligible EC2 instance via Terraform keeps cloud cost minimal while Kustomize manifests under `k8s/` cover Kubernetes orchestration. For real multi-service teams without dedicated platform engineers, ECS Fargate reduces operational overhead compared to EKS.
- **Image Tagging Strategy:** Every push to `main` builds immutable `<semver>-sha-<short>` and `sha-<short>` tags (version read from `service/pyproject.toml`). CD deploys the exact SHA-qualified tag — never `:latest`.
- **Secrets Management:** Zero secrets are committed or hardcoded. CI/CD uses **GitHub OIDC**, EC2 uses its **IAM Instance Profile**, Grafana enforces `GF_SECURITY_ADMIN_PASSWORD` from `.env`, and Kubernetes includes `secret.example.yaml` documenting External Secrets Operator / SealedSecrets.
- **Log Label Cardinality:** Grafana Alloy indexes only bounded fields (`container`, `service`, `env`, `level`, FastAPI route template `path`) as Loki labels. High-cardinality fields (`requestId`, `statusCode`, `durationMs`) are stored as Loki 3.x **structured metadata**.
- **SSM vs. SSH:** Port 22 is closed by default. Both operator access and CD deployments use **AWS SSM**.
- **Explicit Retention:** Prometheus (`15d` / `2GB`), Loki (`168h` / `7d`), and CloudWatch Logs (`7d` staging / `30d` production).

---

## 5. Deployment & Rollback Strategy

1. **Pull Request Gate:** Every PR runs `ruff check`/`format`, `pytest --cov`, Hadolint, ShellCheck, Terraform validation, Kustomize/kubeconform checks, and Trivy failing on `CRITICAL` CVEs.
2. **Release Build:** Merging to `main` builds a multi-arch (`linux/amd64`, `linux/arm64`) image with Buildx GHA caching, pushes immutable tags to GHCR (and optionally ECR), signs the digest via **Cosign**, and uploads an **SPDX SBOM**.
3. **EC2 Rollout & Automatic Rollback:** CD deploys via `aws ssm send-command`, waits for `/health` to return `{"status":"ok"}`. On failure, it automatically restarts `/opt/devops-app/previous_image` and re-verifies `/health`, failing the pipeline for alerting.
4. **Kubernetes Zero-Downtime Rollout:** `RollingUpdate` (`maxSurge: 1`, `maxUnavailable: 0`) waits for `startupProbe` + `readinessProbe` on `/health` before draining old pods via `SIGTERM` (`timeout_graceful_shutdown`). Roll back with `kubectl -n devops-task rollout undo deployment/devops-task-app`.

---

## 6. Security Considerations

- **Runtime Hardening:** Non-root UID `10001`, `readOnlyRootFilesystem: true`, writable `/tmp` tmpfs only, `allowPrivilegeEscalation: false`, `capabilities: { drop: ["ALL"] }`, `seccompProfile: RuntimeDefault`, Pod Security Standards `restricted`.
- **Network Exposure:** Only port `8080` is opened in EC2 SG (no port 22). Only Grafana binds to `127.0.0.1:3000`; Prometheus, Loki, Alloy, Node Exporter, and cAdvisor run on an internal Docker network.
- **IAM & Metadata:** EC2 enforces **IMDSv2** (`http_tokens = "required"`, `hop_limit = 1`). IAM policies are scoped to the app's ECR repository ARN and CloudWatch Log Group ARN.
- **Supply Chain:** Trivy fails CI on `CRITICAL` CVEs and uploads SARIF; CD signs images with Cosign (OIDC keyless) and generates SPDX SBOMs.
- **App Hardening:** FastAPI disables interactive `/docs`/`/redoc` in production, sets `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`, disables the `Server` header, and validates incoming `x-request-id`.

---

## 7. Rough Monthly AWS Cost Estimate (Production Baseline, `us-east-1`)

| Resource | Free Tier / Dev Staging | Modest Production Estimate |
| --- | --- | --- |
| EC2 (`t3.micro` × 1 vs `t3.small` × 2 AZs) | $0 (12-mo Free Tier) / ~$7.60 | ~$30.36 |
| Application Load Balancer (HTTPS + LCU) | $0 (direct EC2 for testing) | ~$22.50 |
| EBS `gp3` (20 GiB encrypted per instance) | ~$1.60 | ~$3.20 |
| CloudWatch Logs (5 GB ingest, 30d retention) | ~$0 (under 5 GB free tier) | ~$2.65 |
| Amazon ECR (5 GB private image storage) | ~$0.50 | ~$0.50 |
| S3 + DynamoDB (Terraform state & locks) | ~$0.05 | ~$0.15 |
| **Estimated Monthly Total** | **~$2 – $10 / mo** | **~$59 – $65 / mo** |

*(Excludes data transfer out above the 100 GB/month free tier. Running EKS adds ~$73/mo for the managed control plane plus worker node costs.)*

---

## 8. What I Would Improve With More Time

- **Distributed Tracing:** Add OpenTelemetry Python instrumentation exporting traces to Grafana Tempo with trace IDs linked from Loki logs.
- **Helm Chart Packaging:** Package `k8s/` as a reusable Helm chart with `values-staging.yaml` and `values-production.yaml`.
- **GitOps & Progressive Delivery:** Adopt ArgoCD with Argo Rollouts for canary deployments driven by Prometheus error-rate metrics.
- **Multi-Window SLO Burn-Rate Alerts:** Replace static error-rate thresholds with Google SRE fast/slow burn-rate rules.
- **Load Testing & Hardening Automation:** Add `k6` load testing to validate HPA scaling and an Ansible playbook for EC2 baseline hardening.

---

## 9. Verification Notes & AI Tools Disclosure

### Verified Locally
- Python modules under `service/app/` and `service/tests/` checked with `python3 -m py_compile`
- `service/tests/test_config.py` passed with `python3 -m unittest`
- `scripts/system_health.sh` syntax (`bash -n`) and live runs (`--json`, exit codes `0` and `1`)
- Docker build & Compose stack: `devops-task-service:1.0.0` (`227MB` disk usage / `54.7MB` compressed content size), all 7 containers healthy, Grafana dashboards verified live (`docs/screenshots/`)
- Terraform static validation: `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate` (`Success! The configuration is valid.`)
- Kubernetes (`kind` cluster `devops-assessment`): `kubectl apply -k k8s/overlays/staging`, zero-downtime rolling update to `1.1.0`, and `kubectl rollout undo` back to `1.0.0`

### Requires External Runtime / CI
- `pytest --cov` & `ruff check` (run inside `service/.venv` after `pip install -r requirements-dev.txt`, and in CI)
- `shellcheck` / `hadolint` / `trivy` (executed automatically in `.github/workflows/ci.yml`)
- `terraform plan` / `apply` (requires AWS credentials and state bucket)

### AI Tools
I used AI tooling to speed up boilerplate drafting for configs, FastAPI scaffolding, manifests, and documentation, then reviewed and adjusted the architecture, IAM scoping, alerting thresholds, and script logic to make sure I understand and can explain every part of the submission.
