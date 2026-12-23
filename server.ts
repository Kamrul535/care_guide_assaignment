import express, { type Request, type Response } from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type * as ArchiverType from 'archiver';

const require = createRequire(import.meta.url);
const archiver = require('archiver') as (
  format: 'zip',
  options?: ArchiverType.ArchiverOptions
) => ArchiverType.Archiver;
import { createServer as createViteServer } from 'vite';
import {
  MetricsRegistry,
  StructuredLogger,
  type LogEntry,
  type LogLevel,
} from './workbench/metrics.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const isProduction = process.env.NODE_ENV === 'production';

// -----------------------------------------------------------------------------
// Live workbench telemetry state (mirrors service/ Python FastAPI endpoints)
// -----------------------------------------------------------------------------
const rawLevel = (process.env.LOG_LEVEL || 'info').toLowerCase();
const logLevel: LogLevel =
  rawLevel === 'debug' || rawLevel === 'warn' || rawLevel === 'error' ? rawLevel : 'info';

const serviceConfig = {
  port: PORT,
  environment: process.env.APP_ENV || (isProduction ? 'production' : 'workbench'),
  version: process.env.APP_VERSION || '1.0.0',
  serviceName: process.env.SERVICE_NAME || 'devops-task-service',
  logLevel,
};

const MAX_LOG_ENTRIES = 250;
const logBuffer: LogEntry[] = [];

const logger = new StructuredLogger({
  level: serviceConfig.logLevel,
  service: serviceConfig.serviceName,
  env: serviceConfig.environment,
  version: serviceConfig.version,
  writer: (line, entry) => {
    logBuffer.unshift(entry);
    if (logBuffer.length > MAX_LOG_ENTRIES) {
      logBuffer.pop();
    }
    process.stdout.write(`${line}\n`);
  },
});

const metrics = new MetricsRegistry({
  version: serviceConfig.version,
  environment: serviceConfig.environment,
});

// Seed initial startup log & baseline metric sample
logger.info('Workbench microservice initialized', {
  port: PORT,
  runtime: `node ${process.version}`,
});

interface TimeSeriesPoint {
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

const MAX_HISTORY_POINTS = 30;
const history: TimeSeriesPoint[] = [];
let prevTotalRequests = 0;
let prevTotalErrors = 0;
let prevSampleTs = Date.now();
let prevCpuInfo = os.cpus();

function calculateHostCpuPct(): number {
  const current = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;

  for (let i = 0; i < current.length; i += 1) {
    const prev = prevCpuInfo[i];
    const curr = current[i];
    if (!prev || !curr) continue;

    const prevTotal =
      prev.times.user + prev.times.nice + prev.times.sys + prev.times.idle + prev.times.irq;
    const currTotal =
      curr.times.user + curr.times.nice + curr.times.sys + curr.times.idle + curr.times.irq;

    idleDiff += curr.times.idle - prev.times.idle;
    totalDiff += currTotal - prevTotal;
  }

  prevCpuInfo = current;
  if (totalDiff <= 0) return 0;
  return Math.round(((totalDiff - idleDiff) / totalDiff) * 1000) / 10;
}

function recordHistoryPoint(): void {
  const now = Date.now();
  const elapsedSec = Math.max(1, (now - prevSampleTs) / 1000);
  const snap = metrics.getSnapshot();

  const reqDelta = Math.max(0, snap.totalRequests - prevTotalRequests);
  const errDelta = Math.max(0, snap.serverErrors - prevTotalErrors);

  prevTotalRequests = snap.totalRequests;
  prevTotalErrors = snap.serverErrors;
  prevSampleTs = now;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const memPct = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 1000) / 10 : 0;

  const date = new Date(now);
  const timeLabel = date.toTimeString().slice(0, 8);

  history.push({
    time: timeLabel,
    ts: now,
    requestsPerSec: Math.round((reqDelta / elapsedSec) * 100) / 100,
    errorRatePct: reqDelta > 0 ? Math.round((errDelta / reqDelta) * 1000) / 10 : 0,
    p50Ms: snap.p50Ms,
    p95Ms: snap.p95Ms,
    p99Ms: snap.p99Ms,
    cpuPct: calculateHostCpuPct(),
    memPct,
    heapMb: Math.round((snap.heapUsedBytes / (1024 * 1024)) * 10) / 10,
    rssMb: Math.round((snap.memoryRssBytes / (1024 * 1024)) * 10) / 10,
    limitMb: 256,
  });

  if (history.length > MAX_HISTORY_POINTS) {
    history.shift();
  }
}

// Observe one real initial sample and sample every 3 seconds
metrics.observeRequest('GET', '/', 200, 0.008);
metrics.observeRequest('GET', '/health', 200, 0.002);
recordHistoryPoint();
const samplingTimer = setInterval(recordHistoryPoint, 3000);
samplingTimer.unref();

// -----------------------------------------------------------------------------
// Repository explorer confinement (strict allowlist + path traversal protection)
// -----------------------------------------------------------------------------
const DELIVERABLE_TOP_LEVEL = new Set([
  'service',
  'terraform',
  'k8s',
  'observability',
  'scripts',
  'docs',
  '.github',
  'Dockerfile',
  '.dockerignore',
  'docker-compose.yml',
  'docker-compose.monitoring.yml',
  '.env.example',
  '.gitignore',
  'README.md',
]);

const EXCLUDED_NAMES = new Set([
  'node_modules',
  '.git',
  'dist',
  '.env',
  'coverage.lcov',
  'coverage.xml',
  '.coverage',
  '__pycache__',
  '.pytest_cache',
  '.ruff_cache',
  '.venv',
  '.DS_Store',
]);

interface RepoTreeEntry {
  path: string;
  name: string;
  type: 'file' | 'directory';
  size?: number;
  category: string;
}

function classifyCategory(relPath: string): string {
  if (relPath.startsWith('service/')) return 'Service';
  if (
    relPath === 'Dockerfile' ||
    relPath === '.dockerignore' ||
    relPath.startsWith('docker-compose')
  ) {
    return 'Container';
  }
  if (relPath.startsWith('.github/')) return 'CI/CD';
  if (relPath.startsWith('terraform/')) return 'Terraform';
  if (relPath.startsWith('k8s/')) return 'Kubernetes';
  if (relPath.startsWith('observability/')) return 'Observability';
  if (relPath.startsWith('scripts/')) return 'Automation';
  return 'Documentation';
}

function collectDeliverableFiles(absDir: string, relBase: string, out: RepoTreeEntry[]): void {
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  for (const entry of entries) {
    if (EXCLUDED_NAMES.has(entry.name)) continue;
    const absPath = path.join(absDir, entry.name);
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      collectDeliverableFiles(absPath, relPath, out);
    } else if (entry.isFile()) {
      const stat = fs.statSync(absPath);
      out.push({
        path: relPath,
        name: entry.name,
        type: 'file',
        size: stat.size,
        category: classifyCategory(relPath),
      });
    }
  }
}

function listDeliverableFiles(): RepoTreeEntry[] {
  const files: RepoTreeEntry[] = [];
  for (const item of DELIVERABLE_TOP_LEVEL) {
    const absPath = path.resolve(WORKSPACE_ROOT, item);
    if (!fs.existsSync(absPath)) continue;
    const stat = fs.statSync(absPath);
    if (stat.isDirectory()) {
      collectDeliverableFiles(absPath, item, files);
    } else if (stat.isFile()) {
      files.push({
        path: item,
        name: item,
        type: 'file',
        size: stat.size,
        category: classifyCategory(item),
      });
    }
  }
  return files;
}

function resolveSafeDeliverablePath(requested: string): string | null {
  if (!requested || typeof requested !== 'string' || requested.includes('\0')) {
    return null;
  }
  const normalized = requested.replace(/\\/g, '/').replace(/^\/+/, '');
  const topSegment = normalized.split('/')[0];
  if (!topSegment || !DELIVERABLE_TOP_LEVEL.has(topSegment)) {
    return null;
  }

  const segments = normalized.split('/');
  if (segments.some((seg) => seg === '..' || EXCLUDED_NAMES.has(seg))) {
    return null;
  }

  const resolved = path.resolve(WORKSPACE_ROOT, normalized);
  if (!resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

// -----------------------------------------------------------------------------
// Express server setup
// -----------------------------------------------------------------------------
async function recordSimulatedCall(
  method: string,
  route: string,
  statusCode: number,
  durationMs: number,
  message: string,
  extra?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const requestId = crypto.randomUUID();
  metrics.observeRequest(method, route, statusCode, durationMs / 1000);

  const fields = {
    requestId,
    method,
    path: route,
    statusCode,
    durationMs: Math.round(durationMs * 100) / 100,
    ...extra,
  };

  if (statusCode >= 500) {
    logger.error(message, fields);
  } else if (statusCode >= 400) {
    logger.warn(message, fields);
  } else {
    logger.info(message, fields);
  }

  return {
    requestId,
    method,
    path: route,
    statusCode,
    durationMs: fields.durationMs,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Baseline response hardening headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Real microservice endpoints
  app.get('/health', (_req: Request, res: Response) => {
    const start = process.hrtime.bigint();
    const payload = {
      status: 'ok',
      service: serviceConfig.serviceName,
      environment: serviceConfig.environment,
      version: serviceConfig.version,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    void recordSimulatedCall('GET', '/health', 200, durationMs, 'Health probe succeeded');
    res.status(200).json(payload);
  });

  app.get('/metrics', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(metrics.toPrometheusText());
  });

  app.get('/api/service', (_req: Request, res: Response) => {
    const start = process.hrtime.bigint();
    const payload = {
      message: 'Hello from DevOps Task!',
      status: 'running',
      version: serviceConfig.version,
    };
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6 + Math.random() * 4;
    void recordSimulatedCall('GET', '/', 200, durationMs, 'HTTP request completed');
    res.status(200).json(payload);
  });

  app.get('/api/service/slow', async (_req: Request, res: Response) => {
    const delayMs = 140 + Math.floor(Math.random() * 180);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await recordSimulatedCall('GET', '/slow', 200, delayMs, 'Slow request completed');
    res.status(200).json({
      message: 'Simulated slow endpoint response',
      delayMs,
      status: 'running',
      version: serviceConfig.version,
    });
  });

  app.get('/api/service/error', async (_req: Request, res: Response) => {
    const durationMs = 12 + Math.random() * 18;
    await recordSimulatedCall('GET', '/error', 500, durationMs, 'HTTP request failed', {
      error: 'Simulated upstream database connection timeout',
    });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Simulated upstream database connection timeout',
    });
  });

  app.post('/api/service/probe', async (req: Request, res: Response) => {
    const allowedTargets = new Set(['hello', 'health', 'slow', 'error', 'not_found']);
    const rawTarget = typeof req.body?.target === 'string' ? req.body.target : 'hello';
    const rawCount = Number(req.body?.count ?? 1);
    const count = Number.isInteger(rawCount) ? Math.min(20, Math.max(1, rawCount)) : 1;

    if (!allowedTargets.has(rawTarget)) {
      res.status(400).json({ error: 'Invalid probe target.' });
      return;
    }

    const results: Record<string, unknown>[] = [];
    for (let i = 0; i < count; i += 1) {
      if (rawTarget === 'hello') {
        const ms = 3 + Math.random() * 14;
        const meta = await recordSimulatedCall('GET', '/', 200, ms, 'HTTP request completed');
        results.push({
          ...meta,
          body: {
            message: 'Hello from DevOps Task!',
            status: 'running',
            version: serviceConfig.version,
          },
        });
      } else if (rawTarget === 'health') {
        const ms = 1 + Math.random() * 4;
        const meta = await recordSimulatedCall('GET', '/health', 200, ms, 'Health probe succeeded');
        results.push({
          ...meta,
          body: {
            status: 'ok',
            service: serviceConfig.serviceName,
            environment: serviceConfig.environment,
            version: serviceConfig.version,
            uptimeSeconds: Math.floor(process.uptime()),
          },
        });
      } else if (rawTarget === 'slow') {
        const ms = 160 + Math.random() * 240;
        const meta = await recordSimulatedCall('GET', '/slow', 200, ms, 'High-latency request completed');
        results.push({
          ...meta,
          body: { message: 'High-latency response', delayMs: Math.round(ms) },
        });
      } else if (rawTarget === 'error') {
        const ms = 15 + Math.random() * 35;
        const meta = await recordSimulatedCall('GET', '/error', 500, ms, 'HTTP request failed', {
          error: 'Simulated upstream dependency timeout',
        });
        results.push({
          ...meta,
          body: { error: 'Internal Server Error', message: 'Simulated upstream dependency timeout' },
        });
      } else {
        const ms = 1 + Math.random() * 3;
        const meta = await recordSimulatedCall('GET', 'unmatched', 404, ms, 'HTTP client error');
        results.push({
          ...meta,
          body: { error: 'Not Found', message: 'The requested endpoint does not exist.' },
        });
      }
    }

    recordHistoryPoint();

    res.status(200).json({
      target: rawTarget,
      count: results.length,
      results,
      snapshot: metrics.getSnapshot(),
    });
  });

  app.get('/api/observability/snapshot', (req: Request, res: Response) => {
    const levelFilter = typeof req.query.level === 'string' ? req.query.level.toLowerCase() : 'all';
    const searchFilter = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const filteredLogs = logBuffer.filter((entry) => {
      if (levelFilter !== 'all' && entry.level !== levelFilter) return false;
      if (searchFilter) {
        const haystack = JSON.stringify(entry).toLowerCase();
        if (!haystack.includes(searchFilter)) return false;
      }
      return true;
    });

    const loadAvg = os.loadavg();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();

    res.status(200).json({
      snapshot: metrics.getSnapshot(),
      prometheusRaw: metrics.toPrometheusText(),
      history,
      logs: filteredLogs.slice(0, 100),
      host: {
        hostname: os.hostname(),
        platform: `${os.platform()} ${os.arch()}`,
        cpus: os.cpus().length,
        loadAverage: {
          m1: Math.round(loadAvg[0] * 100) / 100,
          m5: Math.round(loadAvg[1] * 100) / 100,
          m15: Math.round(loadAvg[2] * 100) / 100,
        },
        memoryTotalMb: Math.round(totalMem / (1024 * 1024)),
        memoryUsedMb: Math.round((totalMem - freeMem) / (1024 * 1024)),
        memoryUsedPct:
          totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 1000) / 10 : 0,
        uptimeSeconds: Math.floor(os.uptime()),
      },
      alerts: [
        {
          name: 'AppInstanceDown',
          severity: 'critical',
          forDuration: '1m',
          expr: 'up{job="devops-app"} == 0',
          firing: false,
          rationale: 'Catches true outages rapidly while absorbing a single transient scrape drop.',
        },
        {
          name: 'AppHighErrorRate',
          severity: 'warning',
          forDuration: '2m',
          expr: 'sum(rate(http_request_errors_total{error_type="server"}[5m])) / clamp_min(sum(rate(http_requests_total[5m])), 0.001) > 0.05',
          firing:
            metrics.getSnapshot().totalRequests > 0 &&
            metrics.getSnapshot().serverErrors / metrics.getSnapshot().totalRequests > 0.05,
          rationale: 'Pages on sustained >5% 5xx ratio without noise from isolated blips.',
        },
        {
          name: 'AppHighLatencyP95',
          severity: 'warning',
          forDuration: '5m',
          expr: 'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m]))) > 0.5',
          firing: metrics.getSnapshot().p95Ms > 500,
          rationale: 'Protects a 500ms p95 SLO while ignoring brief GC pauses or cold starts.',
        },
        {
          name: 'HostDiskUsageHigh',
          severity: 'warning',
          forDuration: '5m',
          expr: '(1 - (node_filesystem_avail_bytes / node_filesystem_size_bytes)) * 100 > 80',
          firing: false,
          rationale: 'Provides runway to prune logs/images before full disk stops Docker.',
        },
        {
          name: 'ContainerMemoryNearLimit',
          severity: 'critical',
          forDuration: '3m',
          expr: '(container_memory_working_set_bytes / container_spec_memory_limit_bytes) * 100 > 85',
          firing: false,
          rationale: 'Leaves 15% headroom before the Linux OOM killer terminates the container.',
        },
      ],
    });
  });

  // Repository file listing & viewing
  app.get('/api/repo/tree', (_req: Request, res: Response) => {
    try {
      const files = listDeliverableFiles();
      res.status(200).json({
        count: files.length,
        totalBytes: files.reduce((acc, f) => acc + (f.size ?? 0), 0),
        files,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list files' });
    }
  });

  app.get('/api/repo/file', (req: Request, res: Response) => {
    const requested = typeof req.query.path === 'string' ? req.query.path : '';
    const safePath = resolveSafeDeliverablePath(requested);
    if (!safePath || !fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
      res.status(404).json({ error: 'File not found or not permitted.' });
      return;
    }

    try {
      const stat = fs.statSync(safePath);
      if (/\.(png|jpe?g|gif|webp|ico)$/i.test(safePath)) {
        res.status(200).json({
          path: requested,
          size: stat.size,
          content: `[Binary image file: ${requested} (${(stat.size / 1024).toFixed(1)} KB) — included in Download Repo zip.]`,
        });
        return;
      }
      const content = fs.readFileSync(safePath, 'utf8');
      res.status(200).json({
        path: requested,
        size: stat.size,
        content,
      });
    } catch {
      res.status(500).json({ error: 'Unable to read file.' });
    }
  });

  app.get('/api/repo/download', (_req: Request, res: Response) => {
    const files = listDeliverableFiles();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="devops-assessment-repo.zip"');

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (err: Error) => {
      logger.error('Archive stream error', { error: err.message });
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to generate zip archive' });
      }
    });

    archive.pipe(res);
    for (const file of files) {
      const absPath = resolveSafeDeliverablePath(file.path);
      if (absPath && fs.existsSync(absPath)) {
        const isScript = file.path.endsWith('.sh');
        archive.file(absPath, {
          name: file.path,
          mode: isScript ? 0o755 : 0o644,
        });
      }
    }
    void archive.finalize();
  });

  // Safe execution of scripts/system_health.sh (validated integer args, no shell)
  app.post('/api/health-script/run', async (req: Request, res: Response) => {
    const scriptPath = path.resolve(WORKSPACE_ROOT, 'scripts/system_health.sh');
    if (!fs.existsSync(scriptPath)) {
      res.status(404).json({ error: 'Health script not found.' });
      return;
    }

    const mode = req.body?.mode === 'help' ? 'help' : req.body?.mode === 'text' ? 'text' : 'json';
    const clampPct = (val: unknown, fallback: number): string => {
      const num = Number(val);
      if (!Number.isFinite(num)) return String(fallback);
      return String(Math.min(100, Math.max(1, Math.round(num))));
    };

    const args: string[] = [scriptPath];
    if (mode === 'help') {
      args.push('--help');
    } else {
      const cpuWarn = clampPct(req.body?.cpu, 85);
      const memWarn = clampPct(req.body?.mem, 85);
      const diskWarn = clampPct(req.body?.disk, 80);
      const logFile = '/tmp/workbench_health_log.txt';

      args.push('--cpu', cpuWarn, '--mem', memWarn, '--disk', diskWarn, '--log-file', logFile);
      if (mode === 'json') {
        args.push('--json');
      }
    }

    let stdout = '';
    let stderr = '';
    let exitCode = 0;

    try {
      const result = await execFileAsync('bash', args, {
        shell: false,
        timeout: 8000,
        maxBuffer: 512 * 1024,
      });
      stdout = result.stdout;
      stderr = result.stderr;
      exitCode = 0;
    } catch (err: unknown) {
      const execErr = err as { code?: number | string; stdout?: string; stderr?: string };
      stdout = execErr.stdout ?? '';
      stderr = execErr.stderr ?? '';
      exitCode = typeof execErr.code === 'number' ? execErr.code : 2;
    }

    let parsed: Record<string, unknown> | null = null;
    if (mode === 'json' && stdout.trim().startsWith('{')) {
      try {
        parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    res.status(200).json({
      command: `bash scripts/system_health.sh ${args.slice(1).join(' ')}`,
      exitCode,
      mode,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      parsed,
    });
  });

  // Mount Vite dev server or serve built static files
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(WORKSPACE_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logger.info('DevOps Workbench server listening', { port: PORT, host: '0.0.0.0' });
  });
}

startServer().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
