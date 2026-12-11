import { Writable } from "node:stream";

import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z, ZodError } from "zod";

import { createApp } from "../src/app";
import { AppError } from "../src/lib/app-error";
import { createLogger } from "../src/lib/logger";
import { errorHandler } from "../src/middleware/error-handler";
import { createRequestLogger } from "../src/middleware/request-logger";

import type { Logger } from "pino";

interface CapturingLogger {
  logger: Logger;
  entries: () => Record<string, unknown>[];
}

function createCapturingLogger(): CapturingLogger {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const logger = createLogger({ level: "info" }, stream);

  return {
    logger,
    entries: () =>
      lines
        .join("")
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

function createErrorApp(logger: Logger): express.Express {
  const app = express();

  app.use(createRequestLogger(logger));
  app.use(express.json());
  app.get("/validation", () => {
    const result = z.object({ email: z.email() }).safeParse({ email: "not-an-email" });

    throw result.error ?? new ZodError([]);
  });
  app.get("/forbidden", () => {
    throw new AppError(403, "Forbidden", "You cannot access this resource.");
  });
  app.get("/unexpected", () => {
    throw new Error("database password leaked");
  });
  app.use(errorHandler);

  return app;
}

describe("API bootstrap", () => {
  it("responds to GET /api/v1/ping", async () => {
    const response = await request(createApp()).get("/api/v1/ping");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", service: "api" });
    expect(typeof response.body.timestamp).toBe("string");
  });

  it("returns a problem+json 404 for unknown routes", async () => {
    const response = await request(createApp()).get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body).toMatchObject({
      type: "about:blank",
      title: "Not Found",
      status: 404,
      instance: "/api/v1/unknown",
    });
    expect(typeof response.body.requestId).toBe("string");
  });

  it("returns a problem+json 400 for malformed JSON", async () => {
    const response = await request(createApp())
      .post("/api/v1/ping")
      .set("Content-Type", "application/json")
      .send("{");

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body).toMatchObject({ title: "Invalid JSON", status: 400 });
  });

  it("responds to GET /health with liveness", async () => {
    const response = await request(createApp()).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", service: "api" });
  });

  it("responds to GET /ready with dependencies when they are up", async () => {
    const response = await request(
      createApp({
        readinessChecks: {
          database: () => Promise.resolve(),
          redis: () => Promise.resolve(),
        },
      }),
    ).get("/ready");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      dependencies: {
        database: { status: "up" },
        redis: { status: "up" },
      },
    });
  });

  it("returns 503 from GET /ready when the database is down", async () => {
    const response = await request(
      createApp({
        readinessChecks: {
          database: () => Promise.reject(new Error("postgresql://secret")),
          redis: () => Promise.resolve(),
        },
      }),
    ).get("/ready");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "unavailable",
      dependencies: {
        database: { status: "down" },
        redis: { status: "up" },
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("postgresql://");
  });
});

describe("request IDs and logging", () => {
  it("echoes an incoming X-Request-Id", async () => {
    const { logger, entries } = createCapturingLogger();
    const response = await request(createApp({ logger }))
      .get("/api/v1/ping")
      .set("X-Request-Id", "request-123");

    expect(response.headers["x-request-id"]).toBe("request-123");

    const completed = entries().find((entry) => entry["responseTime"] !== undefined);

    expect(completed?.["req"]).toMatchObject({ id: "request-123", method: "GET" });
  });

  it("generates a request id when the header is missing", async () => {
    const response = await request(createApp()).get("/api/v1/ping");
    const header = response.headers["x-request-id"];

    expect(typeof header).toBe("string");
    expect(header).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("redacts sensitive fields from logs", () => {
    const { logger, entries } = createCapturingLogger();

    logger.info(
      { password: "hunter2", token: "secret-token", nested: { password: "hunter2" } },
      "login attempt",
    );

    const serialized = JSON.stringify(entries());

    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("secret-token");
    expect(serialized).toContain("[redacted]");
  });
});

describe("error handling", () => {
  it("maps ZodError to a 400 problem+json with field details", async () => {
    const { logger } = createCapturingLogger();
    const response = await request(createErrorApp(logger))
      .get("/validation")
      .set("X-Request-Id", "validation-1");

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body).toMatchObject({
      title: "Validation Error",
      status: 400,
      requestId: "validation-1",
      errors: [{ path: "email" }],
    });
  });

  it("maps AppError to problem+json", async () => {
    const { logger } = createCapturingLogger();
    const response = await request(createErrorApp(logger)).get("/forbidden");

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({
      title: "Forbidden",
      status: 403,
      detail: "You cannot access this resource.",
    });
  });

  it("hides internal details for unexpected errors and logs them", async () => {
    const { logger, entries } = createCapturingLogger();
    const response = await request(createErrorApp(logger)).get("/unexpected");

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      title: "Internal Server Error",
      status: 500,
      detail: "An unexpected error occurred.",
    });
    expect(JSON.stringify(response.body)).not.toContain("database password leaked");
    expect(response.body.stack).toBeUndefined();

    const failed = entries().find((entry) => entry["msg"] === "request failed");

    expect(failed?.["level"]).toBe(50);
    expect(failed?.["requestId"]).toBe(response.body.requestId);
  });
});
