interface ArchitectureDiagramProps {
  onSelectSection: (section: 'service' | 'observability' | 'repository' | 'health') => void;
}

export function ArchitectureDiagram({ onSelectSection }: ArchitectureDiagramProps) {
  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 980 280"
        className="w-full min-w-[740px] h-auto"
        role="img"
        aria-label="End-to-end delivery and observability architecture diagram"
      >
        <defs>
          <marker
            id="arrow-slate"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-400 dark:fill-slate-500" />
          </marker>
          <marker
            id="arrow-blue"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" className="fill-blue-600 dark:fill-blue-400" />
          </marker>
        </defs>

        {/* Top row label */}
        <text
          x="16"
          y="24"
          className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          Delivery pipeline
        </text>

        {/* Node 1: Git Commit */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('repository')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('repository')}
        >
          <rect
            x="16"
            y="40"
            width="148"
            height="74"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="30"
            y="66"
            className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
          >
            Git Commit &amp; PR
          </text>
          <text
            x="30"
            y="86"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            service/ · Dockerfile
          </text>
          <text
            x="30"
            y="102"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            terraform/ · k8s/
          </text>
        </g>

        <line
          x1="164"
          y1="77"
          x2="200"
          y2="77"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.5"
          markerEnd="url(#arrow-slate)"
        />

        {/* Node 2: CI Pipeline */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('repository')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('repository')}
        >
          <rect
            x="202"
            y="40"
            width="184"
            height="74"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="216"
            y="66"
            className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
          >
            GitHub Actions CI
          </text>
          <text
            x="216"
            y="86"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            Ruff · Pytest · Hadolint
          </text>
          <text
            x="216"
            y="102"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            ShellCheck · Trivy CRITICAL
          </text>
        </g>

        <line
          x1="386"
          y1="77"
          x2="422"
          y2="77"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.5"
          markerEnd="url(#arrow-slate)"
        />

        {/* Node 3: Registry */}
        <g>
          <rect
            x="424"
            y="40"
            width="174"
            height="74"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700"
            strokeWidth="1.25"
          />
          <text
            x="438"
            y="66"
            className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
          >
            GHCR / ECR Registry
          </text>
          <text
            x="438"
            y="86"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            amd64 + arm64 · SHA tag
          </text>
          <text
            x="438"
            y="102"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            Cosign OIDC · SPDX SBOM
          </text>
        </g>

        {/* Split arrows to EC2 and K8s */}
        <path
          d="M 598 68 L 634 68 L 634 62 L 664 62"
          fill="none"
          className="stroke-blue-600 dark:stroke-blue-400"
          strokeWidth="1.5"
          markerEnd="url(#arrow-blue)"
        />
        <path
          d="M 598 86 L 634 86 L 634 114 L 664 114"
          fill="none"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.5"
          markerEnd="url(#arrow-slate)"
        />

        {/* Node 4a: EC2 */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('service')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('service')}
        >
          <rect
            x="666"
            y="30"
            width="298"
            height="58"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="680"
            y="54"
            className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
          >
            AWS EC2 (Terraform + SSM Deploy)
          </text>
          <text
            x="680"
            y="73"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            IMDSv2 · No SSH · /health smoke test · Auto-rollback
          </text>
        </g>

        {/* Node 4b: Kubernetes */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('repository')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('repository')}
        >
          <rect
            x="666"
            y="98"
            width="298"
            height="58"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="680"
            y="122"
            className="fill-slate-900 dark:fill-slate-100 text-[13px] font-semibold"
          >
            Kubernetes (Kustomize + HPA + PDB)
          </text>
          <text
            x="680"
            y="141"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            Non-root 10001 · Read-only FS · Zero-downtime rollout
          </text>
        </g>

        {/* Divider */}
        <line
          x1="16"
          y1="176"
          x2="964"
          y2="176"
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* Bottom row label */}
        <text
          x="16"
          y="198"
          className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
        >
          Observability &amp; automation pipeline (internal Docker network, only Grafana exposed)
        </text>

        {/* Obs Node 1 */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('service')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('service')}
        >
          <rect
            x="16"
            y="212"
            width="190"
            height="56"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="30"
            y="236"
            className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
          >
            App · Node · cAdvisor
          </text>
          <text
            x="30"
            y="253"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            /metrics &amp; JSON stdout
          </text>
        </g>

        <line
          x1="206"
          y1="240"
          x2="246"
          y2="240"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.5"
          markerEnd="url(#arrow-slate)"
        />

        {/* Obs Node 2 */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('observability')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('observability')}
        >
          <rect
            x="248"
            y="212"
            width="206"
            height="56"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="262"
            y="236"
            className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
          >
            Prometheus &amp; Alloy
          </text>
          <text
            x="262"
            y="253"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            15d retention · Low-card labels
          </text>
        </g>

        <line
          x1="454"
          y1="240"
          x2="494"
          y2="240"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.5"
          markerEnd="url(#arrow-slate)"
        />

        {/* Obs Node 3 */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('observability')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('observability')}
        >
          <rect
            x="496"
            y="212"
            width="208"
            height="56"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="510"
            y="236"
            className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
          >
            Loki &amp; Grafana (As Code)
          </text>
          <text
            x="510"
            y="253"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            7d logs · 3 JSON dashboards
          </text>
        </g>

        <line
          x1="704"
          y1="240"
          x2="744"
          y2="240"
          className="stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.5"
          markerEnd="url(#arrow-slate)"
        />

        {/* Obs Node 4 */}
        <g
          className="cursor-pointer"
          onClick={() => onSelectSection('health')}
          tabIndex={0}
          role="button"
          onKeyDown={(e) => e.key === 'Enter' && onSelectSection('health')}
        >
          <rect
            x="746"
            y="212"
            width="218"
            height="56"
            rx="8"
            className="fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-blue-500 transition-colors"
            strokeWidth="1.25"
          />
          <text
            x="760"
            y="236"
            className="fill-slate-900 dark:fill-slate-100 text-[12px] font-semibold"
          >
            Alerts &amp; system_health.sh
          </text>
          <text
            x="760"
            y="253"
            className="fill-slate-500 dark:fill-slate-400 text-[11px]"
          >
            5 Prom rules · 5m systemd timer
          </text>
        </g>
      </svg>
    </div>
  );
}
