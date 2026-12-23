import { useState } from 'react';
import { RefreshCw, Play, Copy, Check } from 'lucide-react';
import type { ObservabilitySnapshot } from '../types';

interface LiveServiceViewProps {
  obs: ObservabilitySnapshot | null;
  onRefresh: () => Promise<void>;
}

interface ProbeResponse {
  target: string;
  count: number;
  results: Array<{
    requestId: string;
    method: string;
    path: string;
    statusCode: number;
    durationMs: number;
    body: Record<string, unknown>;
  }>;
}

export function LiveServiceView({ obs, onRefresh }: LiveServiceViewProps) {
  const [busyTarget, setBusyTarget] = useState<string | null>(null);
  const [lastProbe, setLastProbe] = useState<ProbeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'response' | 'metrics' | 'logs'>('response');
  const [logLevel, setLogLevel] = useState<'all' | 'info' | 'warn' | 'error'>('all');
  const [copiedMetrics, setCopiedMetrics] = useState(false);

  async function runProbe(target: 'hello' | 'health' | 'slow' | 'error' | 'not_found', count = 1) {
    setBusyTarget(`${target}-${count}`);
    setError(null);
    try {
      const res = await fetch('/api/service/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, count }),
      });
      if (!res.ok) {
        throw new Error(`Probe request failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as ProbeResponse;
      setLastProbe(data);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to probe service.');
    } finally {
      setBusyTarget(null);
    }
  }

  async function copyMetrics() {
    if (!obs?.prometheusRaw) return;
    await navigator.clipboard.writeText(obs.prometheusRaw);
    setCopiedMetrics(true);
    setTimeout(() => setCopiedMetrics(false), 1800);
  }

  const filteredLogs = (obs?.logs ?? []).filter((entry) =>
    logLevel === 'all' ? true : entry.level === logLevel
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Live Service Console
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Invoke the live workbench endpoints mirroring the Python FastAPI service contract to
            generate real Prometheus counters, latency histogram observations, and structured JSON
            logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh metrics
        </button>
      </div>

      {/* Interactive Endpoint Probes */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            HTTP Endpoint Probes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Simulate normal traffic, slow responses, 404s, or 500 server errors to watch metrics and
            alerts update in real time.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {[
            {
              target: 'hello' as const,
              method: 'GET',
              path: '/ (via /api/service)',
              desc: 'Returns greeting message, running status, and app version.',
              burst: true,
            },
            {
              target: 'health' as const,
              method: 'GET',
              path: '/health',
              desc: 'Liveness and readiness check (returns 503 during graceful SIGTERM shutdown).',
              burst: false,
            },
            {
              target: 'slow' as const,
              method: 'GET',
              path: '/slow (simulated 160–400ms)',
              desc: 'Populates higher histogram buckets to test p95 and p99 latency calculations.',
              burst: true,
            },
            {
              target: 'error' as const,
              method: 'GET',
              path: '/error (HTTP 500)',
              desc: 'Increments http_request_errors_total{error_type="server"} and emits error JSON log.',
              burst: true,
            },
            {
              target: 'not_found' as const,
              method: 'GET',
              path: '/missing (HTTP 404)',
              desc: 'Tests bounded route label ("unmatched") and warning log generation.',
              burst: false,
            },
          ].map((row) => (
            <div
              key={row.target}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 text-sm">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {row.method}
                  </span>
                  <span className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                    {row.path}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{row.desc}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyTarget !== null}
                  onClick={() => void runProbe(row.target, 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3 h-3" />
                  {busyTarget === `${row.target}-1` ? 'Sending...' : 'Send 1'}
                </button>
                {row.burst && (
                  <button
                    type="button"
                    disabled={busyTarget !== null}
                    onClick={() => void runProbe(row.target, 10)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {busyTarget === `${row.target}-10` ? 'Sending...' : 'Send 10'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Inspector Tabs */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[
              { id: 'response' as const, label: 'Last response' },
              { id: 'metrics' as const, label: 'Prometheus /metrics' },
              { id: 'logs' as const, label: `Structured logs (${obs?.logs.length ?? 0})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'metrics' && (
            <button
              type="button"
              onClick={() => void copyMetrics()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {copiedMetrics ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMetrics ? 'Copied' : 'Copy exposition'}
            </button>
          )}

          {activeTab === 'logs' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['all', 'info', 'warn', 'error'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLogLevel(lvl)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    logLevel === lvl
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-5">
          {activeTab === 'response' && (
            lastProbe ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Target: {lastProbe.target}</span>
                  <span aria-hidden="true">·</span>
                  <span>Requests sent: {lastProbe.count}</span>
                  <span aria-hidden="true">·</span>
                  <span>Latest status: HTTP {lastProbe.results[lastProbe.results.length - 1]?.statusCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Duration: {lastProbe.results[lastProbe.results.length - 1]?.durationMs} ms
                  </span>
                </div>
                <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto thin-scroll leading-relaxed">
                  {JSON.stringify(lastProbe.results[lastProbe.results.length - 1], null, 2)}
                </pre>
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  No probe sent yet in this session.
                </p>
                <button
                  type="button"
                  onClick={() => void runProbe('hello', 1)}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  Send first request
                </button>
              </div>
            )
          )}

          {activeTab === 'metrics' && (
            <div className="space-y-4">
              {obs?.snapshot.byRoute.length ? (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3">Route label</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Requests</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                      {obs.snapshot.byRoute.map((r) => (
                        <tr key={`${r.method}-${r.route}-${r.statusCode}`}>
                          <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{r.method}</td>
                          <td className="py-2 px-3 text-slate-900 dark:text-slate-100">{r.route}</td>
                          <td
                            className={`py-2 px-3 font-medium ${
                              r.statusCode.startsWith('5')
                                ? 'text-red-600 dark:text-red-400'
                                : r.statusCode.startsWith('4')
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {r.statusCode}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-900 dark:text-slate-100">
                            {r.count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-auto max-h-[380px] thin-scroll leading-relaxed">
                {obs?.prometheusRaw || 'Loading Prometheus exposition output...'}
              </pre>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-1.5 max-h-[420px] overflow-auto thin-scroll">
              {filteredLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No log entries match the selected level.
                </p>
              ) : (
                filteredLogs.map((entry, idx) => (
                  <div
                    key={`${entry.requestId ?? entry.timestamp}-${idx}`}
                    className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 font-mono text-[11px] leading-relaxed overflow-x-auto"
                  >
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                      <span>{entry.timestamp}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold uppercase ${
                          entry.level === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : entry.level === 'warn'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {entry.level}
                      </span>
                      {entry.path && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800 dark:text-slate-200">
                            {entry.method} {entry.path} ({entry.statusCode})
                          </span>
                        </>
                      )}
                      {typeof entry.durationMs === 'number' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{entry.durationMs}ms</span>
                        </>
                      )}
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 break-all">
                      {JSON.stringify(entry)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
