import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Download,
  FolderGit2,
  LayoutDashboard,
  Menu,
  Moon,
  Server,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { HealthScriptView } from './components/HealthScriptView';
import { LiveServiceView } from './components/LiveServiceView';
import { ObservabilityView } from './components/ObservabilityView';
import { OverviewView } from './components/OverviewView';
import { RepositoryView } from './components/RepositoryView';
import { RunbooksView } from './components/RunbooksView';
import type { NavSection, ObservabilitySnapshot, RepoTreeResponse } from './types';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'service', label: 'Live Service', icon: Server },
  { id: 'observability', label: 'Observability', icon: Activity },
  { id: 'repository', label: 'Repository', icon: FolderGit2 },
  { id: 'health', label: 'Health Script', icon: Terminal },
  { id: 'runbooks', label: 'Runbooks', icon: BookOpen },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('overview');
  const [selectedFile, setSelectedFile] = useState('README.md');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('devops-theme') === 'dark';
  });
  const [obs, setObs] = useState<ObservabilitySnapshot | null>(null);
  const [repo, setRepo] = useState<RepoTreeResponse | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('devops-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const fetchObservability = useCallback(async () => {
    try {
      const res = await fetch('/api/observability/snapshot');
      if (!res.ok) return;
      const data = (await res.json()) as ObservabilitySnapshot;
      setObs(data);
    } catch {
      // Retain last snapshot on transient fetch issues
    }
  }, []);

  useEffect(() => {
    void fetchObservability();
    const timer = window.setInterval(() => {
      void fetchObservability();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [fetchObservability]);

  useEffect(() => {
    fetch('/api/repo/tree')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RepoTreeResponse | null) => {
        if (data) setRepo(data);
      })
      .catch(() => {
        // Ignore transient failure
      });
  }, []);

  const handleOpenFile = (filePath: string) => {
    setSelectedFile(filePath);
    setSection('repository');
    setMobileMenuOpen(false);
  };

  const handleNavigate = (next: NavSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  const currentLabel = NAV_ITEMS.find((item) => item.id === section)?.label ?? 'Overview';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div className="h-14 px-5 flex items-center border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            DevOps Workbench
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <div className="font-medium text-slate-700 dark:text-slate-300">
            devops-task-service
          </div>
          <div className="tabular-nums">
            {repo ? `${repo.count} files` : 'Loading...'} · FastAPI · v1.0.0
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span
                className="font-semibold text-sm text-slate-900 dark:text-slate-50"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                DevOps Workbench
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">Assessment</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {currentLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setDark((prev) => !prev)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <a
              href="/api/repo/download"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download Repo</span>
              <span className="sm:hidden">Zip</span>
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {section === 'overview' && (
            <OverviewView
              obs={obs}
              repo={repo}
              onNavigate={handleNavigate}
              onOpenFile={handleOpenFile}
            />
          )}
          {section === 'service' && (
            <LiveServiceView obs={obs} onRefresh={fetchObservability} />
          )}
          {section === 'observability' && (
            <ObservabilityView
              obs={obs}
              onRefresh={fetchObservability}
              onOpenFile={handleOpenFile}
            />
          )}
          {section === 'repository' && (
            <RepositoryView
              repo={repo}
              selectedPath={selectedFile}
              onSelectPath={setSelectedFile}
            />
          )}
          {section === 'health' && <HealthScriptView onOpenFile={handleOpenFile} />}
          {section === 'runbooks' && <RunbooksView onOpenFile={handleOpenFile} />}
        </main>
      </div>
    </div>
  );
}
