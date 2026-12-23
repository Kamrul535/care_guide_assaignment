import { useState } from 'react';

interface RunbooksViewProps {
  onOpenFile: (path: string) => void;
}

const DESIGN_DECISIONS = [
  {
    area: 'Container base image',
    choice: 'Python 3.12 slim (non-root 10001)',
    tradeoff:
      '~150 MB multi-stage venv build vs ~1.0 GB full Python image. Prebuilt manylinux wheels keep amd64/arm64 CI builds fast; HEALTHCHECK uses stdlib urllib.',
  },
  {
    area: 'Cloud deployment target',
    choice: 'EC2 + Terraform (+ Kustomize K8s)',
    tradeoff:
      'EC2 t3.micro satisfies Free Tier cost discipline; ECS Fargate reduces ops burden for small teams; EKS shines at multi-team scale.',
  },
  {
    area: 'Image tagging',
    choice: '<semver>-sha-<short>',
    tradeoff:
      'Immutable SHA-qualified tags guarantee deterministic rollbacks and full auditability rather than relying on mutable :latest.',
  },
  {
    area: 'Deployment channel',
    choice: 'AWS SSM + GitHub OIDC',
    tradeoff:
      'Port 22 stays closed and zero static AWS access keys exist anywhere in GitHub Secrets or Terraform.',
  },
  {
    area: 'Loki log labels',
    choice: 'Low-cardinality only',
    tradeoff:
      'Only bounded fields (level, path template, env, service) are indexed. requestId & durationMs live in Loki 3 structured metadata.',
  },
  {
    area: 'Secrets management',
    choice: 'Env injection / ESO / SealedSecrets',
    tradeoff:
      'No plain-text secrets in Git. Grafana enforces GF_SECURITY_ADMIN_PASSWORD via .env; K8s ships secret.example.yaml with guidance.',
  },
];

const COST_ITEMS = {
  staging: [
    { item: 'EC2 (t3.micro × 1, Free Tier eligible)', cost: '$0.00 – $7.59' },
    { item: 'EBS gp3 (20 GiB encrypted)', cost: '$1.60' },
    { item: 'CloudWatch Logs (7d retention, < 5 GB)', cost: '$0.00' },
    { item: 'Amazon ECR (image storage)', cost: '$0.50' },
    { item: 'S3 + DynamoDB (Terraform state & locks)', cost: '$0.05' },
  ],
  production: [
    { item: 'EC2 (t3.small × 2 across 2 AZs)', cost: '$30.36' },
    { item: 'Application Load Balancer (HTTPS + LCU)', cost: '$22.50' },
    { item: 'EBS gp3 (2 × 20 GiB encrypted)', cost: '$3.20' },
    { item: 'CloudWatch Logs (30d retention, 5 GB)', cost: '$2.65' },
    { item: 'Amazon ECR (5 GB storage)', cost: '$0.50' },
    { item: 'S3 + DynamoDB (Terraform state & locks)', cost: '$0.15' },
  ],
};

export function RunbooksView({ onOpenFile }: RunbooksViewProps) {
  const [costEnv, setCostEnv] = useState<'staging' | 'production'>('production');
  const rows = COST_ITEMS[costEnv];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Design Decisions &amp; Runbooks
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Key trade-offs, incident investigation steps, EKS production delta, and estimated AWS
            hosting costs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenFile('README.md')}
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Open full README.md
        </button>
      </div>

      {/* Incident Investigation Walkthrough */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Incident Walkthrough: &ldquo;An error spike appears on the Application dashboard&rdquo;
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {[
            {
              n: '01',
              title: 'Scope the spike',
              body: 'Separate 4xx (client/route) vs 5xx (server) ratios on the Application dashboard. Compare against request rate and p95/p99 latency over the exact window.',
            },
            {
              n: '02',
              title: 'Inspect Loki logs',
              body: 'Highlight the spike window to sync the side-by-side Loki panel. Filter with {service="devops-task-app", level="error"} | json to inspect path, statusCode, and error text.',
            },
            {
              n: '03',
              title: 'Check resource limits',
              body: 'Open Containers (cAdvisor) and Host (Node Exporter) for the same window to rule out OOM kills (>85% memory limit), CPU throttling, or >80% disk saturation.',
            },
            {
              n: '04',
              title: 'Correlate & roll back',
              body: 'Match the version field in logs against recent CD runs. If correlated with a release, roll back via kubectl rollout undo or SSM previous_image before debugging.',
            },
          ].map((s) => (
            <div
              key={s.n}
              className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80"
            >
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Step {s.n}
              </div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{s.title}</div>
              <p className="mt-1.5 text-slate-600 dark:text-slate-400 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Design Decisions */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Architectural Trade-offs
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Decision Area</th>
                <th className="py-2.5 px-4">Chosen Approach</th>
                <th className="py-2.5 px-5">Reasoning &amp; Trade-off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {DESIGN_DECISIONS.map((d) => (
                <tr key={d.area}>
                  <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {d.area}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {d.choice}
                  </td>
                  <td className="py-3 px-5 text-slate-600 dark:text-slate-400 leading-relaxed">
                    {d.tradeoff}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cost Estimate + EKS Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Estimated AWS Cost (us-east-1)
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['staging', 'production'] as const).map((env) => (
                <button
                  key={env}
                  type="button"
                  onClick={() => setCostEnv(env)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    costEnv === env
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {env}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {rows.map((r) => (
              <div key={r.item} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-700 dark:text-slate-300">{r.item}</span>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                  {r.cost}
                </span>
              </div>
            ))}
            <div className="px-5 py-3 flex items-center justify-between gap-4 bg-slate-50/80 dark:bg-slate-800/40 font-semibold">
              <span className="text-slate-900 dark:text-slate-100">Approximate Monthly Total</span>
              <span className="font-mono text-slate-900 dark:text-slate-50 tabular-nums">
                {costEnv === 'staging' ? '~$2 – $10 / mo' : '~$59 – $65 / mo'}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Local Cluster vs. Production EKS
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {[
              { k: 'Ingress', v: 'AWS Load Balancer Controller + ACM TLS + WAF' },
              { k: 'Secrets', v: 'External Secrets Operator ← AWS Secrets Manager' },
              { k: 'Scaling', v: 'Karpenter / Cluster Autoscaler across 3 AZs' },
              { k: 'Workload IAM', v: 'IRSA / EKS Pod Identity (scoped least privilege)' },
              { k: 'Observability', v: 'kube-prometheus-stack + Loki + Alloy DaemonSet' },
              { k: 'Control plane', v: '+$73/mo EKS cluster fee plus worker nodes' },
            ].map((row) => (
              <div key={row.k} className="px-5 py-2.5 flex items-center justify-between gap-4">
                <span className="font-medium text-slate-900 dark:text-slate-100 shrink-0">
                  {row.k}
                </span>
                <span className="text-right text-slate-600 dark:text-slate-400">{row.v}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
