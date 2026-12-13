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
    });
  });

  it("echoes the request id header and includes it in problem details", async () => {
    const response = await request(createApp())
      .get("/api/v1/unknown")
      .set("X-Request-Id", "client-request-1");

    expect(response.headers["x-request-id"]).toBe("client-request-1");
    expect(response.body.requestId).toBe("client-request-1");
  });

  it("marks API responses as non-cacheable", async () => {
    const response = await request(createApp()).get("/api/v1/ping");

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["pragma"]).toBe("no-cache");
  });

  it("redacts invitation tokens and OAuth codes from request logs", async () => {
    const { logger, entries } = createCapturingLogger();
    const app = express();

    app.use(createRequestLogger(logger));
    app.get("/api/v1/invitations/:token", (_request, response) => {
      response.status(200).json({ status: "ok" });
    });
    app.get("/api/v1/auth/oauth/google/callback", (_request, response) => {
      response.status(200).json({ status: "ok" });
    });

    await request(app).get("/api/v1/invitations/super-secret-invitation-token");
    await request(app).get(
      "/api/v1/auth/oauth/google/callback?code=secret-authorization-code&state=secret-oauth-state",
    );

    const serialized = JSON.stringify(entries());

    expect(serialized).not.toContain("super-secret-invitation-token");
    expect(serialized).not.toContain("secret-authorization-code");
    expect(serialized).not.toContain("secret-oauth-state");
    expect(serialized).toContain("invitations/[redacted]");
    expect(serialized).toContain("code=[redacted]");
    expect(serialized).toContain("state=[redacted]");
  });

  it("redacts session cookies and CSRF tokens from request and response logs", async () => {
    const { logger, entries } = createCapturingLogger();
    const app = express();

    app.use(createRequestLogger(logger));
    app.get("/session", (_request, response) => {
      response.cookie("kad_refresh", "super-secret-refresh-token", { httpOnly: true });
      response.cookie("kad_csrf", "super-secret-csrf-token");
      response.status(200).json({ status: "ok" });
    });

    await request(app).get("/session").set("X-CSRF-Token", "super-secret-request-csrf");

    const serialized = JSON.stringify(entries());

    expect(serialized).not.toContain("super-secret-refresh-token");
    expect(serialized).not.toContain("super-secret-csrf-token");
    expect(serialized).not.toContain("super-secret-request-csrf");
    expect(serialized).toContain("[redacted]");
  });

  it("maps validation errors to problem+json", async () => {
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

describe("CORS", () => {
  const app = createApp({ corsOrigins: ["http://localhost:3000"] });

  it("allows the configured web origin with credentials", async () => {
    const response = await request(app).get("/api/v1/ping").set("Origin", "http://localhost:3000");

    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers["access-control-expose-headers"]).toContain("X-Request-Id");
  });

  it("does not allow other origins", async () => {
    const response = await request(app).get("/api/v1/ping").set("Origin", "http://evil.example");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers preflight requests for the custom request id header", async () => {
    const response = await request(app)
      .options("/api/v1/ping")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,x-request-id,x-organization-id");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(response.headers["access-control-allow-headers"]).toContain("X-Request-Id");
    expect(response.headers["access-control-allow-headers"]).toContain("X-Organization-Id");
  });

  it("skips CORS entirely when no origins are configured", async () => {
    const response = await request(createApp())
      .get("/api/v1/ping")
      .set("Origin", "http://localhost:3000");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
