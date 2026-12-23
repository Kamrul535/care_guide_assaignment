// Internal telemetry helpers for the live web preview server.
// The standalone deployable deliverable microservice lives under service/ (Python FastAPI).

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  service: string;
  env: string;
  version: string;
  requestId?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  durationMs?: number;
  error?: string;
  [key: string]: unknown;
}

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export class StructuredLogger {
  private readonly minPriority: number;
  private readonly service: string;
  private readonly env: string;
  private readonly version: string;
  private readonly writer: (line: string, entry: LogEntry) => void;

  constructor(options: {
    level: LogLevel;
    service: string;
    env: string;
    version: string;
    writer?: (line: string, entry: LogEntry) => void;
  }) {
    this.minPriority = LEVEL_PRIORITY[options.level];
    this.service = options.service;
    this.env = options.env;
    this.version = options.version;
    this.writer =
      options.writer ??
      ((line: string) => {
        process.stdout.write(`${line}\n`);
      });
  }

  private emit(level: LogLevel, message: string, fields: Record<string, unknown> = {}): void {
    if (LEVEL_PRIORITY[level] < this.minPriority) return;
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      service: this.service,
      env: this.env,
      version: this.version,
      ...fields,
    };
    this.writer(JSON.stringify(entry), entry);
  }

  info(message: string, fields?: Record<string, unknown>): void {
    this.emit('info', message, fields);
  }
  warn(message: string, fields?: Record<string, unknown>): void {
    this.emit('warn', message, fields);
  }
  error(message: string, fields?: Record<string, unknown>): void {
    this.emit('error', message, fields);
  }
}

export const DEFAULT_LATENCY_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5,
] as const;

interface HistogramSeries {
  buckets: number[];
  sum: number;
  count: number;
}

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/"/g, '\\"');
}

function formatLabels(labels: Record<string, string>): string {
  const parts = Object.entries(labels).map(([k, v]) => `${k}="${escapeLabelValue(v)}"`);
  return `{${parts.join(',')}}`;
}

export interface MetricsSnapshot {
  totalRequests: number;
  totalErrors: number;
  serverErrors: number;
  clientErrors: number;
  avgLatencyMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  byRoute: Array<{ method: string; route: string; statusCode: string; count: number }>;
  memoryRssBytes: number;
  heapUsedBytes: number;
  uptimeSeconds: number;
}

export class MetricsRegistry {
  private readonly requestsTotal = new Map<string, number>();
  private readonly errorsTotal = new Map<string, number>();
  private readonly durationHistograms = new Map<string, HistogramSeries>();
  private readonly buckets: readonly number[] = DEFAULT_LATENCY_BUCKETS;
  private readonly version: string;
  private readonly environment: string;
  private readonly startedAt = Date.now();

  constructor(options: { version: string; environment: string }) {
    this.version = options.version;
    this.environment = options.environment;
  }

  observeRequest(
    method: string,
    route: string,
    statusCode: number,
    durationSeconds: number
  ): void {
    const safeMethod = method.toUpperCase().slice(0, 12);
    const safeRoute = route || 'unmatched';
    const statusStr = String(statusCode);
    const key = `${safeMethod}\u0000${safeRoute}\u0000${statusStr}`;
    this.requestsTotal.set(key, (this.requestsTotal.get(key) ?? 0) + 1);

    if (statusCode >= 400) {
      const errorType = statusCode >= 500 ? 'server' : 'client';
      const errKey = `${safeMethod}\u0000${safeRoute}\u0000${statusStr}\u0000${errorType}`;
      this.errorsTotal.set(errKey, (this.errorsTotal.get(errKey) ?? 0) + 1);
    }

    const histKey = `${safeMethod}\u0000${safeRoute}`;
    let series = this.durationHistograms.get(histKey);
    if (!series) {
      series = { buckets: new Array<number>(this.buckets.length).fill(0), sum: 0, count: 0 };
      this.durationHistograms.set(histKey, series);
    }
    const clamped = Math.max(0, durationSeconds);
    for (let i = 0; i < this.buckets.length; i += 1) {
      if (clamped <= this.buckets[i]) series.buckets[i] += 1;
    }
    series.sum += clamped;
    series.count += 1;
  }

  private computeAggregateQuantile(quantile: number): number {
    const totals = new Array<number>(this.buckets.length).fill(0);
    let totalCount = 0;
    for (const series of this.durationHistograms.values()) {
      for (let i = 0; i < this.buckets.length; i += 1) totals[i] += series.buckets[i];
      totalCount += series.count;
    }
    if (totalCount === 0) return 0;
    const rank = quantile * totalCount;
    let prevCount = 0;
    let prevBound = 0;
    for (let i = 0; i < this.buckets.length; i += 1) {
      const c = totals[i];
      if (c >= rank) {
        const delta = c - prevCount;
        const frac = delta > 0 ? (rank - prevCount) / delta : 0;
        return Math.round((prevBound + frac * (this.buckets[i] - prevBound)) * 100000) / 100;
      }
      prevCount = c;
      prevBound = this.buckets[i];
    }
    return Math.round(this.buckets[this.buckets.length - 1] * 1000);
  }

  getSnapshot(): MetricsSnapshot {
    let totalRequests = 0;
    let serverErrors = 0;
    let clientErrors = 0;
    const byRoute: MetricsSnapshot['byRoute'] = [];
    for (const [raw, count] of this.requestsTotal.entries()) {
      const [method = 'GET', route = 'unmatched', statusCode = '0'] = raw.split('\u0000');
      totalRequests += count;
      byRoute.push({ method, route, statusCode, count });
    }
    for (const [raw, count] of this.errorsTotal.entries()) {
      if (raw.split('\u0000')[3] === 'server') serverErrors += count;
      else clientErrors += count;
    }
    let totalSum = 0;
    let totalCount = 0;
    for (const series of this.durationHistograms.values()) {
      totalSum += series.sum;
      totalCount += series.count;
    }
    const mem = process.memoryUsage();
    return {
      totalRequests,
      totalErrors: serverErrors + clientErrors,
      serverErrors,
      clientErrors,
      avgLatencyMs: totalCount > 0 ? Math.round((totalSum / totalCount) * 100000) / 100 : 0,
      p50Ms: this.computeAggregateQuantile(0.5),
      p95Ms: this.computeAggregateQuantile(0.95),
      p99Ms: this.computeAggregateQuantile(0.99),
      byRoute: byRoute.sort((a, b) => b.count - a.count),
      memoryRssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }

  toPrometheusText(): string {
    const lines: string[] = [];
    const mem = process.memoryUsage();
    const uptimeSeconds = (Date.now() - this.startedAt) / 1000;

    lines.push('# HELP app_info Static build and environment metadata for the service.');
    lines.push('# TYPE app_info gauge');
    lines.push(`app_info${formatLabels({ version: this.version, environment: this.environment })} 1`);

    lines.push('# HELP http_requests_total Total number of HTTP requests handled.');
    lines.push('# TYPE http_requests_total counter');
    for (const [raw, count] of this.requestsTotal.entries()) {
      const [method = 'GET', route = 'unmatched', statusCode = '0'] = raw.split('\u0000');
      lines.push(`http_requests_total${formatLabels({ method, route, status_code: statusCode })} ${count}`);
    }

    lines.push('# HELP http_request_errors_total Total number of HTTP error responses (4xx/5xx).');
    lines.push('# TYPE http_request_errors_total counter');
    for (const [raw, count] of this.errorsTotal.entries()) {
      const [method = 'GET', route = 'unmatched', statusCode = '500', errorType = 'server'] = raw.split('\u0000');
      lines.push(
        `http_request_errors_total${formatLabels({ method, route, status_code: statusCode, error_type: errorType })} ${count}`
      );
    }

    lines.push('# HELP http_request_duration_seconds HTTP request latency in seconds.');
    lines.push('# TYPE http_request_duration_seconds histogram');
    for (const [raw, series] of this.durationHistograms.entries()) {
      const [method = 'GET', route = 'unmatched'] = raw.split('\u0000');
      for (let i = 0; i < this.buckets.length; i += 1) {
        lines.push(
          `http_request_duration_seconds_bucket${formatLabels({ method, route, le: String(this.buckets[i]) })} ${series.buckets[i]}`
        );
      }
      lines.push(`http_request_duration_seconds_bucket${formatLabels({ method, route, le: '+Inf' })} ${series.count}`);
      lines.push(`http_request_duration_seconds_sum${formatLabels({ method, route })} ${series.sum.toFixed(6)}`);
      lines.push(`http_request_duration_seconds_count${formatLabels({ method, route })} ${series.count}`);
    }

    lines.push('# HELP process_uptime_seconds Seconds since the service process started.');
    lines.push('# TYPE process_uptime_seconds gauge');
    lines.push(`process_uptime_seconds ${uptimeSeconds.toFixed(2)}`);

    lines.push('# HELP process_resident_memory_bytes Resident memory size in bytes.');
    lines.push('# TYPE process_resident_memory_bytes gauge');
    lines.push(`process_resident_memory_bytes ${mem.rss}`);

    lines.push('');
    return lines.join('\n');
  }
}
