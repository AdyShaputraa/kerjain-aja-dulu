import { serverEnvSchema } from "@kad/shared";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../src/app";
import { registerQueueMetrics, resetQueueMetricsForTests } from "../src/lib/metrics";
import { assessProductionReadiness } from "../src/lib/production-readiness";
import {
  applySentryAlertPlan,
  createSentryHttpClient,
  type SentryAlertApi,
  type SentryAlertPlan,
} from "../src/modules/observability/sentry-alerts";

const TOKEN = "metrics-token-at-least-32-characters";
const checks = {
  database: async () => undefined,
  redis: async () => undefined,
};

function productionEnv(overrides: Record<string, string | undefined> = {}) {
  return serverEnvSchema.parse({
    NODE_ENV: "production",
    PORT: "4000",
    LOG_LEVEL: "info",
    APP_URL: "https://app.example.com",
    API_PUBLIC_URL: "https://api.example.com",
    TRUST_PROXY_HOPS: "1",
    CORS_ORIGIN: "https://app.example.com",
    DATABASE_URL: "postgresql://kad:strong-password@db.internal:5432/kerjain",
    DATABASE_CONNECTION_LIMIT: "20",
    REDIS_URL: "rediss://redis.internal:6379",
    READ_CACHE_SECONDS: "5",
    JWT_ACCESS_SECRET: "a".repeat(40),
    JWT_REFRESH_SECRET: "b".repeat(40),
    S3_ENDPOINT: "https://s3.example.com",
    S3_BUCKET: "kerjain",
    S3_ACCESS_KEY_ID: "real-key",
    S3_SECRET_ACCESS_KEY: "real-secret",
    SMTP_HOST: "smtp.example.com",
    SMTP_FROM: "noreply@example.com",
    COOKIE_DOMAIN: ".example.com",
    METRICS_TOKEN: TOKEN,
    SENTRY_DSN: "https://public@o1.ingest.sentry.io/1",
    SENTRY_TRACES_SAMPLE_RATE: "0.1",
    ...overrides,
  });
}

afterEach(() => {
  resetQueueMetricsForTests();
});

describe("metrics endpoint", () => {
  it("is disabled when no token is configured", async () => {
    const response = await request(createApp()).get("/api/v1/metrics");

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("METRICS_DISABLED");
  });

  it("requires the exact bearer token", async () => {
    const app = createApp({ metricsToken: TOKEN, metricsChecks: checks });

    const missing = await request(app).get("/api/v1/metrics");
    const wrong = await request(app)
      .get("/api/v1/metrics")
      .set("Authorization", "Bearer wrong-token");

    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(missing.body.code).toBe("METRICS_UNAUTHORIZED");
  });

  it("exposes request, latency, dependency, and queue metrics", async () => {
    registerQueueMetrics("test-queue", {
      getJobCounts: async () => ({ wait: 2, active: 1, delayed: 0, prioritized: 0 }),
    });
    const app = createApp({ metricsToken: TOKEN, metricsChecks: checks });

    await request(app).get("/api/v1/ping");
    const response = await request(app)
      .get("/api/v1/metrics")
      .set("Authorization", `Bearer ${TOKEN}`);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/plain");
    expect(response.text).toContain("kad_http_requests_total");
    expect(response.text).toContain('route="/api/v1/ping"');
    expect(response.text).toContain("kad_http_request_duration_seconds_bucket");
    expect(response.text).toContain('kad_dependency_up{dependency="database"} 1');
    expect(response.text).toContain('kad_dependency_up{dependency="redis"} 1');
    expect(response.text).toContain('kad_queue_depth{queue="test-queue"} 3');
  });

  it("reports a down dependency as zero", async () => {
    const app = createApp({
      metricsToken: TOKEN,
      metricsChecks: {
        database: async () => {
          throw new Error("database down");
        },
        redis: async () => undefined,
      },
    });

    const response = await request(app)
      .get("/api/v1/metrics")
      .set("Authorization", `Bearer ${TOKEN}`);

    expect(response.text).toContain('kad_dependency_up{dependency="database"} 0');
    expect(response.text).toContain('kad_dependency_up{dependency="redis"} 1');
  });
});

describe("production readiness", () => {
  it("accepts a hardened configuration and reports soft warnings", () => {
    const assessment = assessProductionReadiness(productionEnv());

    expect(assessment.ready).toBe(true);
    expect(assessment.errors).toEqual([]);
    expect(assessment.warnings).toEqual([]);
  });

  it("rejects placeholder secrets, plain HTTP, local dependencies, and weak metrics tokens", () => {
    const assessment = assessProductionReadiness(
      productionEnv({
        APP_URL: "http://localhost:3000",
        API_PUBLIC_URL: "http://localhost:4000",
        CORS_ORIGIN: "http://localhost:3000",
        DATABASE_URL: "postgresql://kerjain:kerjain@localhost:5432/kerjain",
        REDIS_URL: "redis://localhost:6379",
        JWT_ACCESS_SECRET: "replace-with-at-least-32-characters-access-secret",
        JWT_REFRESH_SECRET: "replace-with-at-least-32-characters-refresh-secret",
        S3_ENDPOINT: "http://localhost:9000",
        S3_ACCESS_KEY_ID: "minioadmin",
        S3_SECRET_ACCESS_KEY: "minioadmin",
        METRICS_TOKEN: "short",
      }),
    );

    expect(assessment.ready).toBe(false);
    const keys = assessment.errors.map((issue) => issue.key);

    expect(keys).toEqual(
      expect.arrayContaining([
        "APP_URL",
        "API_PUBLIC_URL",
        "CORS_ORIGIN",
        "DATABASE_URL",
        "REDIS_URL",
        "JWT_ACCESS_SECRET",
        "JWT_REFRESH_SECRET",
        "S3_ENDPOINT",
        "S3_ACCESS_KEY_ID",
        "METRICS_TOKEN",
      ]),
    );
    expect(assessment.errors.every((issue) => !issue.message.includes("replace-with"))).toBe(true);
  });

  it("warns when observability and proxy settings are missing", () => {
    const assessment = assessProductionReadiness(
      productionEnv({
        SENTRY_DSN: undefined,
        SENTRY_TRACES_SAMPLE_RATE: undefined,
        TRUST_PROXY_HOPS: "0",
      }),
    );

    expect(assessment.ready).toBe(true);
    expect(assessment.warnings.map((issue) => issue.key)).toEqual(
      expect.arrayContaining(["SENTRY_DSN", "SENTRY_TRACES_SAMPLE_RATE", "TRUST_PROXY_HOPS"]),
    );
  });
});

function plan(): SentryAlertPlan {
  return {
    issueAlerts: [
      {
        name: "KAD high errors",
        conditions: [{ id: "event_frequency", value: 100, interval: "5m" }],
      },
      { name: "KAD new issue", conditions: [{ id: "first_seen" }] },
    ],
    metricAlerts: [{ name: "KAD p95", aggregate: "p95(transaction.duration)" }],
  };
}

describe("sentry alert configuration", () => {
  it("creates new alerts and updates existing ones by name", async () => {
    const calls: string[] = [];
    const api: SentryAlertApi = {
      listIssueAlerts: async () => [{ id: "rule-1", name: "KAD high errors" }],
      createIssueAlert: async (definition) => {
        calls.push(`create:${definition.name}`);
      },
      updateIssueAlert: async (id, definition) => {
        calls.push(`update:${id}:${definition.name}`);
      },
      listMetricAlerts: async () => [],
      createMetricAlert: async (definition) => {
        calls.push(`create:${definition.name}`);
      },
      updateMetricAlert: async (id, definition) => {
        calls.push(`update:${id}:${definition.name}`);
      },
    };

    const summary = await applySentryAlertPlan(plan(), api);

    expect(summary).toEqual({
      created: ["KAD new issue", "KAD p95"],
      updated: ["KAD high errors"],
    });
    expect(calls).toEqual([
      "update:rule-1:KAD high errors",
      "create:KAD new issue",
      "create:KAD p95",
    ]);
  });

  it("rejects duplicate alert names before calling Sentry", async () => {
    const api: SentryAlertApi = {
      listIssueAlerts: vi.fn(async () => []),
      createIssueAlert: vi.fn(async () => undefined),
      updateIssueAlert: vi.fn(async () => undefined),
      listMetricAlerts: vi.fn(async () => []),
      createMetricAlert: vi.fn(async () => undefined),
      updateMetricAlert: vi.fn(async () => undefined),
    };

    await expect(
      applySentryAlertPlan(
        {
          issueAlerts: [{ name: "same" }],
          metricAlerts: [{ name: "same" }],
        },
        api,
      ),
    ).rejects.toThrow("duplicate name");
    expect(api.listIssueAlerts).not.toHaveBeenCalled();
  });

  it("uses the documented Sentry API paths and bearer token", async () => {
    const calls: { method: string; url: string; init?: RequestInit }[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url: String(url), init });

      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    const client = createSentryHttpClient({
      token: "secret-token",
      organization: "acme",
      project: "kad-api",
      baseUrl: "https://sentry.example.com/api/0",
      fetchImpl,
    });

    await client.listIssueAlerts();
    await client.listMetricAlerts();
    await client.createIssueAlert({ name: "alert" });
    await client.updateMetricAlert("42", { name: "alert" });

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET https://sentry.example.com/api/0/projects/acme/kad-api/rules/",
      "GET https://sentry.example.com/api/0/organizations/acme/alert-rules/",
      "POST https://sentry.example.com/api/0/projects/acme/kad-api/rules/",
      "PUT https://sentry.example.com/api/0/organizations/acme/alert-rules/42/",
    ]);
    expect((calls[0]?.init?.headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer secret-token",
    );
  });

  it("surfaces Sentry API errors with the status", async () => {
    const client = createSentryHttpClient({
      token: "secret-token",
      organization: "acme",
      project: "kad-api",
      fetchImpl: async () =>
        new Response("invalid rule", { status: 400, headers: { "Content-Type": "text/plain" } }),
    });

    await expect(client.createIssueAlert({ name: "bad" })).rejects.toThrow("400: invalid rule");
  });
});
