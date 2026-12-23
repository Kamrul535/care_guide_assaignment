import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, Search } from 'lucide-react';
import type { RepoTreeResponse } from '../types';

interface RepositoryViewProps {
  repo: RepoTreeResponse | null;
  selectedPath: string;
  onSelectPath: (path: string) => void;
}

const CATEGORIES = [
  'All',
  'Service',
  'Container',
  'CI/CD',
  'Terraform',
  'Kubernetes',
  'Observability',
  'Automation',
  'Documentation',
];

export function RepositoryView({ repo, selectedPath, onSelectPath }: RepositoryViewProps) {
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [content, setContent] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!selectedPath) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/repo/file?path=${encodeURIComponent(selectedPath)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { path: string; size: number; content: string };
      })
      .then((data) => {
        if (!cancelled) {
          setContent(data.content);
          setFileSize(data.size);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load the selected file.');
          setContent('');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPath]);

  const files = (repo?.files ?? []).filter((f) => {
    if (category !== 'All' && f.category !== category) return false;
    if (search.trim() && !f.path.toLowerCase().includes(search.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  async function handleCopy() {
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadFile() {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedPath.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  const lines = content ? content.split('\n') : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Repository Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect every real configuration, manifest, workflow, script, and source file packaged in
            the deliverable archive.
          </p>
        </div>

        <a
          href="/api/repo/download"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          Download all ({repo?.count ?? 0} files)
        </a>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit max-w-full overflow-x-auto">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Split Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter file paths..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
          </div>

          <div className="max-h-[560px] overflow-y-auto thin-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
            {files.map((file) => {
              const active = file.path === selectedPath;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => onSelectPath(file.path)}
                  className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-70" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[11.5px] truncate">{file.path}</div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {file.category} · {file.size ? `${Math.max(0.1, file.size / 1024).toFixed(1)} KB` : '0 KB'}
                    </div>
                  </div>
                </button>
              );
            })}
            {files.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No files match this filter.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {selectedPath}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {lines.length} lines · {(fileSize / 1024).toFixed(1)} KB
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!content}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                disabled={!content}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-6 space-y-2 animate-pulse">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-3.5 rounded bg-slate-200 dark:bg-slate-800"
                  style={{ width: `${55 + ((idx * 17) % 40)}%` }}
                />
              ))}
            </div>
          ) : error ? (
            <div className="p-8 text-center text-xs text-red-600 dark:text-red-400">{error}</div>
          ) : (
            <div className="bg-slate-950 text-slate-100 overflow-auto max-h-[560px] thin-scroll">
              <table className="w-full font-mono text-[11.5px] leading-5 border-collapse">
                <tbody>
                  {lines.map((line, i) => (
                    <tr key={i} className="hover:bg-slate-900/70">
                      <td className="select-none text-right pr-4 pl-4 py-0 text-slate-600 align-top w-12 tabular-nums">
                        {i + 1}
                      </td>
                      <td className="pr-5 py-0 whitespace-pre text-slate-200">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
