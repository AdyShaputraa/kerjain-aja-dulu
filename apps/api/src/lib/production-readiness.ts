import type { ServerEnv } from "@kad/shared";

export interface ReadinessIssue {
  severity: "error" | "warning";
  key: string;
  message: string;
}

export interface ReadinessAssessment {
  ready: boolean;
  errors: ReadinessIssue[];
  warnings: ReadinessIssue[];
}

const PLACEHOLDER_SECRET = /replace-with|change-me|changeme|test-.+-secret|local-secret/i;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;

function hostOf(value: string): string {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
}

function isHttps(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Checks the parts of production configuration that no schema can enforce:
 * TLS, public hosts, distinct non-placeholder secrets, and observability.
 * Application secrets are never included in the returned messages.
 */
export function assessProductionReadiness(env: ServerEnv): ReadinessAssessment {
  const errors: ReadinessIssue[] = [];
  const warnings: ReadinessIssue[] = [];

  function error(key: string, message: string): void {
    errors.push({ severity: "error", key, message });
  }

  function warning(key: string, message: string): void {
    warnings.push({ severity: "warning", key, message });
  }

  if (!isHttps(env.APP_URL)) {
    error("APP_URL", "APP_URL must use https in production.");
  }

  if (!isHttps(env.API_PUBLIC_URL)) {
    error("API_PUBLIC_URL", "API_PUBLIC_URL must use https in production.");
  }

  for (const origin of env.CORS_ORIGIN.split(",").map((value) => value.trim())) {
    if (!isHttps(origin)) {
      error("CORS_ORIGIN", "Every CORS origin must use https in production.");
    }

    if (LOCAL_HOST.test(hostOf(origin))) {
      error("CORS_ORIGIN", "CORS_ORIGIN must not point at a local host in production.");
    }
  }

  if (PLACEHOLDER_SECRET.test(env.JWT_ACCESS_SECRET)) {
    error("JWT_ACCESS_SECRET", "JWT_ACCESS_SECRET still looks like a placeholder.");
  }

  if (PLACEHOLDER_SECRET.test(env.JWT_REFRESH_SECRET)) {
    error("JWT_REFRESH_SECRET", "JWT_REFRESH_SECRET still looks like a placeholder.");
  }

  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    error("JWT_REFRESH_SECRET", "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ.");
  }

  if (LOCAL_HOST.test(hostOf(env.DATABASE_URL))) {
    error("DATABASE_URL", "DATABASE_URL must not point at localhost in production.");
  }

  if (!env.DATABASE_CONNECTION_LIMIT || env.DATABASE_CONNECTION_LIMIT < 20) {
    warning(
      "DATABASE_CONNECTION_LIMIT",
      "Set DATABASE_CONNECTION_LIMIT (at least 20 per API instance) to handle load.",
    );
  }

  if (LOCAL_HOST.test(hostOf(env.REDIS_URL))) {
    error("REDIS_URL", "REDIS_URL must not point at localhost in production.");
  }

  if (env.REDIS_URL.startsWith("redis://")) {
    warning("REDIS_URL", "Use rediss:// for encrypted Redis connections in production.");
  }

  if (!env.READ_CACHE_SECONDS || env.READ_CACHE_SECONDS === 0) {
    warning(
      "READ_CACHE_SECONDS",
      "Set READ_CACHE_SECONDS (2-10) to cache hot board and project reads in process.",
    );
  }

  if (!isHttps(env.S3_ENDPOINT)) {
    error("S3_ENDPOINT", "S3_ENDPOINT must use https in production.");
  }

  if (env.S3_ACCESS_KEY_ID === "minioadmin" || env.S3_SECRET_ACCESS_KEY === "minioadmin") {
    error("S3_ACCESS_KEY_ID", "S3 credentials still use the local MinIO defaults.");
  }

  if (!env.METRICS_TOKEN) {
    error("METRICS_TOKEN", "METRICS_TOKEN is required for the observability dashboard.");
  } else if (env.METRICS_TOKEN.length < 24) {
    error("METRICS_TOKEN", "METRICS_TOKEN must be at least 24 characters.");
  }

  if (!env.SENTRY_DSN) {
    warning("SENTRY_DSN", "SENTRY_DSN is not set; error alerts will not be delivered.");
  }

  if ((env.SENTRY_TRACES_SAMPLE_RATE ?? 0) <= 0) {
    warning(
      "SENTRY_TRACES_SAMPLE_RATE",
      "Set SENTRY_TRACES_SAMPLE_RATE above 0 to monitor p95 latency in Sentry.",
    );
  }

  if (env.TRUST_PROXY_HOPS === 0) {
    warning(
      "TRUST_PROXY_HOPS",
      "TRUST_PROXY_HOPS is 0; client IPs and rate limiting may be wrong behind a proxy.",
    );
  }

  if (!env.COOKIE_DOMAIN && hostOf(env.APP_URL) !== hostOf(env.API_PUBLIC_URL)) {
    warning(
      "COOKIE_DOMAIN",
      "APP_URL and API_PUBLIC_URL use different hosts; set COOKIE_DOMAIN so the web app can read the CSRF cookie.",
    );
  }

  return { ready: errors.length === 0, errors, warnings };
}
