import { ArrowRight, Download } from 'lucide-react';
import type { NavSection, ObservabilitySnapshot, RepoTreeResponse } from '../types';
import { ArchitectureDiagram } from './ArchitectureDiagram';

interface OverviewViewProps {
  obs: ObservabilitySnapshot | null;
  repo: RepoTreeResponse | null;
  onNavigate: (section: NavSection) => void;
  onOpenFile: (filePath: string) => void;
}

const DELIVERABLE_STEPS: Array<{
  step: string;
  title: string;
  summary: string;
  primaryPath: string;
  target: NavSection;
}> = [
  {
    step: '01',
    title: 'Application & Containerization',
    summary:
      'Python 3.12 FastAPI service (/, /health, /metrics), structured JSON stdout logs, SIGTERM graceful shutdown, pytest + Ruff, slim multi-stage Dockerfile (UID 10001), and docker-compose.yml.',
    primaryPath: 'Dockerfile',
    target: 'service',
  },
  {
    step: '02',
    title: 'CI/CD Pipeline (GitHub Actions)',
    summary:
      'PR quality & Trivy CRITICAL gate, Hadolint & ShellCheck, multi-arch amd64/arm64 Buildx with caching, semver+SHA tags, OIDC + SSM deploy with auto-rollback, Cosign, and SBOM.',
    primaryPath: '.github/workflows/cd.yml',
    target: 'repository',
  },
  {
    step: '03',
    title: 'Infrastructure as Code (Terraform)',
    summary:
      'Parameterized staging/production EC2 stack with minimal SG (no SSH), scoped ECR & CloudWatch IAM instance profile, IMDSv2, log retention, and S3+DynamoDB state backend.',
    primaryPath: 'terraform/main.tf',
    target: 'repository',
  },
  {
    step: '04',
    title: 'Kubernetes Deployment',
    summary:
      'Kustomize base with staging/production overlays: Deployment (2–3 replicas, zero-downtime RollingUpdate, /health probes), Service, Ingress, HPA, PDB, non-root read-only rootfs.',
    primaryPath: 'k8s/base/deployment.yaml',
    target: 'repository',
  },
  {
    step: '05',
    title: 'Observability Stack',
    summary:
      'All 6 required tools in docker-compose.monitoring.yml (Prometheus, Grafana, Loki, Alloy, Node Exporter, cAdvisor), 3 provisioned JSON dashboards, Loki correlation, 5 alerts.',
    primaryPath: 'docker-compose.monitoring.yml',
    target: 'observability',
  },
  {
    step: '06',
    title: 'Linux Automation Scripting',
    summary:
      'Strict Bash health monitor (CPU, memory, disks, load, top 5 memory processes), --json output, log rotation, configurable thresholds, 0/1/2 exit codes, systemd timer & cron.',
    primaryPath: 'scripts/system_health.sh',
    target: 'health',
  },
  {
    step: '07',
    title: 'Documentation & Architecture',
    summary:
      'Comprehensive README covering setup, diagrams, trade-offs, rollback strategy, security hardening, AWS cost estimate, EKS changes, incident walkthrough, and AI disclosure.',
    primaryPath: 'README.md',
    target: 'runbooks',
  },
];

export function OverviewView({ obs, repo, onNavigate, onOpenFile }: OverviewViewProps) {
  const totalRequests = obs?.snapshot.totalRequests ?? 0;
  const firingAlerts = obs?.alerts.filter((a) => a.firing).length ?? 0;
  const fileCount = repo?.count ?? 0;
  const totalKb = repo ? Math.round(repo.totalBytes / 1024) : 0;

  return (
    <div className="space-y-8">
      {/* Intro heading */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Take-home technical assessment · Python FastAPI · AWS · Kubernetes · Observability
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            End-to-end production service delivery
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Every required deliverable is generated as clean, runnable repository files centered on
            a Python 3.12 FastAPI microservice, alongside a live workbench to probe endpoints,
            inspect Prometheus metrics and structured JSON logs, and run the host health script.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('service')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Probe live service
            <ArrowRight className="w-4 h-4" />
          </button>
          <a
            href="/api/repo/download"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Download zip
          </a>
        </div>
      </div>

      {/* Flat single-elevation KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Assessment steps</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            7 / 7
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Plus Cosign, SBOM, Alertmanager
          </p>
        </div>

        <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Repository artifacts</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {fileCount > 0 ? fileCount : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totalKb > 0 ? `${totalKb} KB total source & configs` : 'Loading repository tree'}
          </p>
        </div>

        <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Live service requests</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {totalRequests}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            p95 latency: {obs ? `${obs.snapshot.p95Ms.toFixed(1)} ms` : '—'}
          </p>
        </div>

        <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Prometheus alerts</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {firingAlerts === 0 ? 'Healthy' : `${firingAlerts} firing`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {obs?.alerts.length ?? 5} configured rules
          </p>
        </div>
      </div>

      {/* Architecture diagram */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              System Architecture
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select any stage in the diagram to jump directly to its implementation or live view.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenFile('README.md')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Read full README.md
          </button>
        </div>
        <ArchitectureDiagram
          onSelectSection={(section) => onNavigate(section)}
        />
      </section>

      {/* Deliverables table */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Deliverable Matrix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete mapping to the DevOps Engineer Candidate Assessment specification.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('repository')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Browse all files
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                <th className="py-2.5 px-5 w-14">Step</th>
                <th className="py-2.5 px-4">Deliverable</th>
                <th className="py-2.5 px-4 hidden md:table-cell">Primary Entry File</th>
                <th className="py-2.5 px-5 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {DELIVERABLE_STEPS.map((item) => (
                <tr
                  key={item.step}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-5 align-top font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.step}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                      {item.summary}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 align-top hidden md:table-cell">
                    <button
                      type="button"
                      onClick={() => onOpenFile(item.primaryPath)}
                      className="font-mono text-xs text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      {item.primaryPath}
                    </button>
                  </td>
                  <td className="py-3.5 px-5 align-top text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate(item.target)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
