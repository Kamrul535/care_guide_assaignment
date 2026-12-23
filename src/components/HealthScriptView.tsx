import { useState } from 'react';
import { Play } from 'lucide-react';
import type { HealthScriptResult } from '../types';

interface HealthScriptViewProps {
  onOpenFile: (path: string) => void;
}

export function HealthScriptView({ onOpenFile }: HealthScriptViewProps) {
  const [cpu, setCpu] = useState(85);
  const [mem, setMem] = useState(85);
  const [disk, setDisk] = useState(80);
  const [mode, setMode] = useState<'json' | 'text' | 'help'>('json');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<HealthScriptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runScript() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch('/api/health-script/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, cpu, mem, disk }),
      });
      if (!res.ok) throw new Error(`Execution failed with HTTP ${res.status}`);
      const data = (await res.json()) as HealthScriptResult;
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute system_health.sh');
    } finally {
      setRunning(false);
    }
  }

  const parsed = result?.parsed ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Host Health Script Runner
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Execute the real Bash script{' '}
            <button
              type="button"
              onClick={() => onOpenFile('scripts/system_health.sh')}
              className="font-mono text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              scripts/system_health.sh
            </button>{' '}
            with safe, validated numeric threshold flags. Exit codes: 0 healthy · 1 warning · 2
            critical.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void runScript()}
          disabled={running}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Running...' : 'Run health check'}
        </button>
      </div>

      {/* Controls */}
      <section className="p-5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-5">
        <div>
          <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            <span>CPU warning (%)</span>
            <span className="font-mono tabular-nums">{cpu}%</span>
          </label>
          <input
            type="range"
            min={1}
            max={100}
            value={cpu}
            onChange={(e) => setCpu(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>

        <div>
          <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            <span>Memory warning (%)</span>
            <span className="font-mono tabular-nums">{mem}%</span>
          </label>
          <input
            type="range"
            min={1}
            max={100}
            value={mem}
            onChange={(e) => setMem(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>

        <div>
          <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            <span>Disk warning (%)</span>
            <span className="font-mono tabular-nums">{disk}%</span>
          </label>
          <input
            type="range"
            min={1}
            max={100}
            value={disk}
            onChange={(e) => setDisk(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Output mode
          </span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['json', 'text', 'help'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md uppercase transition-colors ${
                  mode === m
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all">
              $ {result.command}
            </div>
            <div
              className={`font-mono text-xs font-semibold whitespace-nowrap ${
                result.exitCode === 2
                  ? 'text-red-600 dark:text-red-400'
                  : result.exitCode === 1
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              exit {result.exitCode}{' '}
              {result.exitCode === 0 ? '(healthy)' : result.exitCode === 1 ? '(warning)' : '(critical)'}
            </div>
          </div>

          {parsed && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Mounted Filesystems
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 px-4">Mount</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-4 text-right">Used %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                      {parsed.disks.map((d) => (
                        <tr key={`${d.filesystem}-${d.mount}`}>
                          <td className="py-2 px-4 text-slate-900 dark:text-slate-100">{d.mount}</td>
                          <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{d.type}</td>
                          <td
                            className={`py-2 px-4 text-right font-medium ${
                              d.usedPct >= parsed.thresholds.diskCrit
                                ? 'text-red-600 dark:text-red-400'
                                : d.usedPct >= parsed.thresholds.diskWarn
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {d.usedPct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Top 5 Processes by Memory
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 px-4">PID</th>
                        <th className="py-2 px-3">Command</th>
                        <th className="py-2 px-3 text-right">MEM %</th>
                        <th className="py-2 px-4 text-right">CPU %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                      {parsed.topProcessesByMemory.map((p) => (
                        <tr key={p.pid}>
                          <td className="py-2 px-4 text-slate-500 dark:text-slate-400">{p.pid}</td>
                          <td className="py-2 px-3 text-slate-900 dark:text-slate-100">{p.command}</td>
                          <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">
                            {p.memPct}%
                          </td>
                          <td className="py-2 px-4 text-right text-slate-700 dark:text-slate-300">
                            {p.cpuPct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-auto max-h-80 thin-scroll leading-relaxed">
            {parsed ? JSON.stringify(parsed, null, 2) : result.stdout || result.stderr || '(no output)'}
          </pre>
        </div>
      )}

      {/* Scheduling Artifacts */}
      <section className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
          Scheduling &amp; Log Rotation Units
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onOpenFile('scripts/systemd/system-health.service')}
              className="font-mono text-blue-600 dark:text-blue-400 hover:underline"
            >
              scripts/systemd/system-health.service
            </button>
            <p className="text-slate-600 dark:text-slate-400">
              Hardened oneshot unit with ProtectSystem=strict, PrivateTmp, and NoNewPrivileges.
            </p>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onOpenFile('scripts/systemd/system-health.timer')}
              className="font-mono text-blue-600 dark:text-blue-400 hover:underline"
            >
              scripts/systemd/system-health.timer
            </button>
            <p className="text-slate-600 dark:text-slate-400">
              Fires every 5 minutes with Persistent=true to catch missed runs after reboots.
            </p>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onOpenFile('scripts/cron/system-health.cron')}
              className="font-mono text-blue-600 dark:text-blue-400 hover:underline"
            >
              scripts/cron/system-health.cron
            </button>
            <p className="text-slate-600 dark:text-slate-400">
              Drop-in /etc/cron.d alternative running every 5 minutes under dedicated user.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
