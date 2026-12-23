import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Zap } from 'lucide-react';
import type { ObservabilitySnapshot } from '../types';

interface ObservabilityViewProps {
  obs: ObservabilitySnapshot | null;
  onRefresh: () => Promise<void>;
  onOpenFile: (filePath: string) => void;
}

export function ObservabilityView({ obs, onRefresh, onOpenFile }: ObservabilityViewProps) {
  const [dashboard, setDashboard] = useState<'application' | 'host' | 'containers'>('application');
  const [logQuery, setLogQuery] = useState('');
  const [injecting, setInjecting] = useState(false);

  async function injectErrorSpike() {
    setInjecting(true);
    try {
      await fetch('/api/service/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'error', count: 5 }),
      });
      await fetch('/api/service/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'slow', count: 3 }),
      });
      await onRefresh();
    } finally {
      setInjecting(false);
    }
  }

  const history = obs?.history ?? [];
  const filteredLogs = (obs?.logs ?? []).filter((entry) => {
    if (!logQuery.trim()) return true;
    return JSON.stringify(entry).toLowerCase().includes(logQuery.trim().toLowerCase());
  });

  const lastPoint = history[history.length - 1];
  const memLimitPct = lastPoint
    ? Math.min(100, Math.round((lastPoint.rssMb / lastPoint.limitMb) * 1000) / 10)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Observability Dashboards
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live preview mirroring the three provisioned Grafana dashboards exported under{' '}
            <button
              type="button"
              onClick={() => onOpenFile('observability/grafana/dashboards/application.json')}
              className="font-mono text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              observability/grafana/dashboards/
            </button>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={injecting}
            onClick={() => void injectErrorSpike()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            {injecting ? 'Generating...' : 'Trigger error spike'}
          </button>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[
              { id: 'application' as const, label: 'Application' },
              { id: 'host' as const, label: 'Host' },
              { id: 'containers' as const, label: 'Containers' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDashboard(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dashboard === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Application Dashboard + Side-by-side Loki Logs Panel */}
      {dashboard === 'application' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Request rate (req/s)
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {lastPoint?.requestsPerSec.toFixed(2) ?? '0.00'}/s
                </span>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={32} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '11px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="requestsPerSec"
                      name="req/s"
                      stroke="#2563eb"
                      fill="#2563eb"
                      fillOpacity={0.14}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Server error rate (%)
                </h2>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    (lastPoint?.errorRatePct ?? 0) > 5
                      ? 'text-red-600 dark:text-red-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {lastPoint?.errorRatePct.toFixed(1) ?? '0.0'}%
                </span>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={32} />
                    <ReferenceLine y={5} stroke="#d97706" strokeDasharray="4 4" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '11px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="errorRatePct"
                      name="5xx %"
                      stroke="#dc2626"
                      fill="#dc2626"
                      fillOpacity={0.14}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Latency p50 / p95 / p99 (ms)
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  p95: {obs?.snapshot.p95Ms.toFixed(1) ?? '0.0'}ms
                </span>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={36} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '11px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Line type="monotone" dataKey="p50Ms" name="p50 ms" stroke="#16a34a" dot={false} strokeWidth={1.75} isAnimationActive={false} />
                    <Line type="monotone" dataKey="p95Ms" name="p95 ms" stroke="#d97706" dot={false} strokeWidth={1.75} isAnimationActive={false} />
                    <Line type="monotone" dataKey="p99Ms" name="p99 ms" stroke="#dc2626" dot={false} strokeWidth={1.75} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Side-by-side Loki Logs Correlation Panel */}
          <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Correlated Structured Logs (Loki view)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Low-cardinality labels (level, path, env) indexed; requestId &amp; durationMs kept as structured metadata.
                </p>
              </div>
              <input
                type="search"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="Filter by error, /slow, level..."
                className="w-full sm:w-64 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 thin-scroll font-mono text-[11px]">
              {filteredLogs.slice(0, 30).map((entry, idx) => (
                <div
                  key={`${entry.requestId ?? entry.timestamp}-${idx}`}
                  className="px-5 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <span className="text-slate-400 shrink-0 tabular-nums">
                    {entry.timestamp.slice(11, 19)}
                  </span>
                  <span
                    className={`w-12 uppercase font-semibold shrink-0 ${
                      entry.level === 'error'
                        ? 'text-red-600 dark:text-red-400'
                        : entry.level === 'warn'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {entry.level}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300 shrink-0 tabular-nums">
                    {entry.method ? `${entry.method} ${entry.path} ${entry.statusCode}` : 'system'}
                  </span>
                  <span className="text-slate-600 dark:text-slate-400 truncate">
                    {entry.error ? `${entry.message}: ${entry.error}` : entry.message}
                  </span>
                  {typeof entry.durationMs === 'number' && (
                    <span className="sm:ml-auto text-slate-400 shrink-0 tabular-nums">
                      {entry.durationMs}ms
                    </span>
                  )}
                </div>
              ))}
              {filteredLogs.length === 0 && (
                <p className="px-5 py-8 text-center font-sans text-xs text-slate-500 dark:text-slate-400">
                  No structured logs match &ldquo;{logQuery}&rdquo;.
                </p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Host Dashboard (Node Exporter live metrics) */}
      {dashboard === 'host' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Hostname</p>
              <p className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {obs?.host.hostname ?? '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {obs?.host.platform ?? ''}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">CPU cores</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {obs?.host.cpus ?? '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Current: {lastPoint?.cpuPct.toFixed(1) ?? '0.0'}%
              </p>
            </div>
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Host memory</p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {obs?.host.memoryUsedPct.toFixed(1) ?? '0.0'}%
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {obs ? `${obs.host.memoryUsedMb} / ${obs.host.memoryTotalMb} MiB` : ''}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Load average</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {obs
                  ? `${obs.host.loadAverage.m1} / ${obs.host.loadAverage.m5} / ${obs.host.loadAverage.m15}`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">1m / 5m / 15m</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Host CPU utilization (%)
              </h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#64748b' }} width={34} />
                    <ReferenceLine y={85} stroke="#d97706" strokeDasharray="4 4" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '11px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="cpuPct"
                      name="CPU %"
                      stroke="#2563eb"
                      fill="#2563eb"
                      fillOpacity={0.14}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Host memory utilization (%)
              </h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#64748b' }} width={34} />
                    <ReferenceLine y={85} stroke="#d97706" strokeDasharray="4 4" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '11px',
                        color: '#f1f5f9',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="memPct"
                      name="Memory %"
                      stroke="#0d9488"
                      fill="#0d9488"
                      fillOpacity={0.14}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Containers Dashboard (process memory vs 256M limit) */}
      {dashboard === 'containers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Service memory vs 256 MiB container limit
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {lastPoint?.rssMb.toFixed(1) ?? '0.0'} / 256 MiB ({memLimitPct}%)
              </span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#64748b' }} minTickGap={24} />
                  <YAxis domain={[0, 280]} tick={{ fontSize: 10, fill: '#64748b' }} width={38} />
                  <ReferenceLine y={256} stroke="#dc2626" strokeDasharray="4 4" label={{ value: '256M limit', position: 'insideTopRight', fontSize: 10, fill: '#dc2626' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                      fontSize: '11px',
                      color: '#f1f5f9',
                    }}
                  />
                  <Line type="monotone" dataKey="rssMb" name="RSS (MiB)" stroke="#2563eb" dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="heapMb" name="Heap Used (MiB)" stroke="#16a34a" dot={false} strokeWidth={1.75} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Docker Compose Stack Isolation
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3">Component</th>
                      <th className="py-2 px-3">Version</th>
                      <th className="py-2 px-3">Host Port</th>
                      <th className="py-2 pl-3 text-right">Retention</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                    {[
                      { name: 'prometheus', ver: 'v3.2.1', port: 'internal', ret: '15d / 2GB' },
                      { name: 'grafana', ver: '11.5.2', port: '127.0.0.1:3000', ret: 'volume' },
                      { name: 'loki', ver: '3.4.2', port: 'internal', ret: '168h (7d)' },
                      { name: 'alloy', ver: 'v1.7.1', port: 'internal', ret: 'WAL' },
                      { name: 'node-exporter', ver: 'v1.9.0', port: 'internal', ret: 'stateless' },
                      { name: 'cadvisor', ver: 'v0.51.0', port: 'internal', ret: 'stateless' },
                    ].map((svc) => (
                      <tr key={svc.name}>
                        <td className="py-2 pr-3 text-slate-900 dark:text-slate-100">{svc.name}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{svc.ver}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{svc.port}</td>
                        <td className="py-2 pl-3 text-right text-slate-500 dark:text-slate-400">{svc.ret}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenFile('docker-compose.monitoring.yml')}
              className="mt-4 self-start text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Inspect docker-compose.monitoring.yml
            </button>
          </div>
        </div>
      )}

      {/* Alerting Rules Table */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Prometheus Alerting Rules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluated from observability/prometheus/alerts.yml with justified thresholds and for durations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenFile('observability/prometheus/alerts.yml')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            View alerts.yml
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Alert</th>
                <th className="py-2.5 px-4">State</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">For</th>
                <th className="py-2.5 px-5">Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {(obs?.alerts ?? []).map((rule) => (
                <tr key={rule.name}>
                  <td className="py-3 px-5 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {rule.name}
                  </td>
                  <td
                    className={`py-3 px-4 font-medium whitespace-nowrap ${
                      rule.firing
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {rule.firing ? 'Firing' : 'OK'}
                  </td>
                  <td className="py-3 px-4 capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {rule.severity}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {rule.forDuration}
                  </td>
                  <td className="py-3 px-5 text-slate-600 dark:text-slate-400">{rule.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
