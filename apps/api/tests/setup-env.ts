import "dotenv/config";

const defaults: Record<string, string> = {
  NODE_ENV: "test",
  APP_URL: "http://localhost:3000",
  CORS_ORIGIN: "http://localhost:3000",
  DATABASE_URL: "postgresql://kerjain:kerjain@localhost:5432/kerjain_aja_dulu",
  REDIS_URL: "redis://localhost:6379",
  JWT_ACCESS_SECRET: "test-access-secret-at-least-32-characters",
  JWT_REFRESH_SECRET: "test-refresh-secret-at-least-32-characters",
  S3_ENDPOINT: "http://localhost:9000",
  S3_BUCKET: "kerjain-aja-dulu-test",
  S3_ACCESS_KEY_ID: "test",
  S3_SECRET_ACCESS_KEY: "test",
  SMTP_HOST: "localhost",
};

for (const [key, value] of Object.entries(defaults)) {
  process.env[key] ??= value;
}

// Tests must be deterministic: disable the hot-read caches and keep every worker's
// connection pool small enough for the shared PostgreSQL service.
process.env["READ_CACHE_SECONDS"] = "0";
process.env["DATABASE_CONNECTION_LIMIT"] = "20";
process.env["DATABASE_POOL_TIMEOUT"] = "10";
