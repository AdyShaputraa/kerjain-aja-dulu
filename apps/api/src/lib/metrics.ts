import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from "@prometheus-io/client";

export interface MetricsChecks {
  database: () => Promise<unknown>;
  redis: () => Promise<unknown>;
}

export const metricsRegistry = new Registry();

collectDefaultMetrics({ register: metricsRegistry, prefix: "kad_node_" });

export const httpRequestsTotal = new Counter({
  name: "kad_http_requests_total",
  help: "HTTP requests handled by the API.",
  labelNames: ["method", "route", "status"],
  registers: [metricsRegistry],
});

export const httpRequestDurationSeconds = new Histogram({
  name: "kad_http_request_duration_seconds",
  help: "HTTP request latency in seconds.",
  labelNames: ["method", "route", "status"],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2, 5],
  registers: [metricsRegistry],
});

export const dependencyUp = new Gauge({
  name: "kad_dependency_up",
  help: "Whether a dependency is reachable (1 up, 0 down).",
  labelNames: ["dependency"],
  registers: [metricsRegistry],
});

export const queueDepth = new Gauge({
  name: "kad_queue_depth",
  help: "Jobs waiting, active, or delayed in a background queue.",
  labelNames: ["queue"],
  registers: [metricsRegistry],
});

export const queueFailuresTotal = new Counter({
  name: "kad_queue_failures_total",
  help: "Background jobs that failed after all retries.",
  labelNames: ["queue"],
  registers: [metricsRegistry],
});

interface QueueCounts {
  getJobCounts(...types: string[]): Promise<Record<string, number>>;
}

const queueProviders = new Map<string, QueueCounts>();

export function registerQueueMetrics(name: string, queue: QueueCounts): void {
  queueProviders.set(name, queue);
}

export function observeHttpRequest(input: {
  method: string;
  route: string;
  status: number;
  durationSeconds: number;
}): void {
  const labels = {
    method: input.method,
    route: input.route,
    status: String(input.status),
  };

  httpRequestsTotal.inc(labels);
  httpRequestDurationSeconds.observe(labels, input.durationSeconds);
}

export function recordQueueFailure(queue: string): void {
  queueFailuresTotal.inc({ queue });
}

async function setDependencyStatus(checks: MetricsChecks): Promise<void> {
  const entries: [string, () => Promise<unknown>][] = [
    ["database", checks.database],
    ["redis", checks.redis],
  ];

  await Promise.all(
    entries.map(async ([name, check]) => {
      try {
        await check();
        dependencyUp.set({ dependency: name }, 1);
      } catch {
        dependencyUp.set({ dependency: name }, 0);
      }
    }),
  );
}

async function setQueueDepth(): Promise<void> {
  await Promise.all(
    [...queueProviders.entries()].map(async ([name, queue]) => {
      try {
        const counts = await queue.getJobCounts("wait", "active", "delayed", "prioritized");
        const depth =
          (counts["wait"] ?? 0) +
          (counts["active"] ?? 0) +
          (counts["delayed"] ?? 0) +
          (counts["prioritized"] ?? 0);

        queueDepth.set({ queue: name }, depth);
      } catch {
        queueDepth.set({ queue: name }, 0);
      }
    }),
  );
}

export async function renderMetrics(checks: MetricsChecks): Promise<string> {
  await Promise.all([setDependencyStatus(checks), setQueueDepth()]);

  return metricsRegistry.metrics();
}

export function metricsContentType(): string {
  return metricsRegistry.contentType;
}

export function resetQueueMetricsForTests(): void {
  queueProviders.clear();
}
