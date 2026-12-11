import { describe, expect, it } from "vitest";

import { parseEnv, serverEnvSchema, webEnvSchema } from "../src/env";

const validServerEnv = {
  NODE_ENV: "test",
  PORT: "4100",
  APP_URL: "http://localhost:3000",
  CORS_ORIGIN: "http://localhost:3000,http://localhost:3001",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/kerjain",
  REDIS_URL: "redis://localhost:6379",
  JWT_ACCESS_SECRET: "a".repeat(32),
  JWT_REFRESH_SECRET: "b".repeat(32),
  S3_ENDPOINT: "http://localhost:9000",
  S3_BUCKET: "kerjain-aja-dulu",
  S3_ACCESS_KEY_ID: "minioadmin",
  S3_SECRET_ACCESS_KEY: "minioadmin",
  SMTP_HOST: "localhost",
};

describe("serverEnvSchema", () => {
  it("parses valid values and applies defaults", () => {
    const env = parseEnv(serverEnvSchema, validServerEnv);

    expect(env.PORT).toBe(4100);
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.SMTP_PORT).toBe(1025);
    expect(env.S3_REGION).toBe("us-east-1");
    expect(env.SMTP_FROM).toBe("noreply@kerjain-aja-dulu.local");
  });

  it("rejects an unknown log level", () => {
    expect(() => parseEnv(serverEnvSchema, { ...validServerEnv, LOG_LEVEL: "verbose" })).toThrow(
      /LOG_LEVEL/,
    );
  });

  it("reports missing required variables by name", () => {
    expect(() => parseEnv(serverEnvSchema, { ...validServerEnv, DATABASE_URL: undefined })).toThrow(
      /DATABASE_URL/,
    );
  });

  it("rejects JWT secrets shorter than 32 characters", () => {
    expect(() =>
      parseEnv(serverEnvSchema, { ...validServerEnv, JWT_ACCESS_SECRET: "short" }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it("rejects an invalid CORS origin list", () => {
    expect(() =>
      parseEnv(serverEnvSchema, { ...validServerEnv, CORS_ORIGIN: "not-a-url" }),
    ).toThrow(/CORS_ORIGIN/);
  });

  it("treats an empty optional SENTRY_DSN as undefined", () => {
    const env = parseEnv(serverEnvSchema, { ...validServerEnv, SENTRY_DSN: "" });

    expect(env.SENTRY_DSN).toBeUndefined();
  });
});

describe("webEnvSchema", () => {
  it("parses a valid web environment", () => {
    const env = parseEnv(webEnvSchema, {
      NEXT_PUBLIC_API_URL: "http://localhost:4000",
    });

    expect(env.NODE_ENV).toBe("development");
    expect(env.NEXT_PUBLIC_API_URL).toBe("http://localhost:4000");
  });

  it("reports a missing API URL", () => {
    expect(() => parseEnv(webEnvSchema, {})).toThrow(/NEXT_PUBLIC_API_URL/);
  });
});
