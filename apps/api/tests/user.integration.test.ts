import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app";
import { createAccessTokenService, type AccessTokenService } from "../src/lib/access-token";

import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("user settings integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let userId: string;
  let token: string;
  let suffix: string;

  function headers() {
    return { Authorization: `Bearer ${token}` };
  }

  beforeAll(async () => {
    const { prisma: client } = await import("../src/lib/prisma");
    prisma = client;
    accessTokens = createAccessTokenService({
      secret: process.env["JWT_ACCESS_SECRET"] ?? "test-access-secret-at-least-32-characters",
    });
    app = createApp({
      logger: (await import("../src/lib/logger")).createLogger({ level: "silent" }),
    });
    suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({
      data: {
        email: `profile-${suffix}@settings.test`,
        name: "Andi",
        emailVerifiedAt: new Date(),
      },
    });

    userId = user.id;
    token = await accessTokens.sign(user.id);
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("returns the profile with default preferences", async () => {
    const response = await request(app).get("/api/v1/users/me").set(headers());

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      id: userId,
      email: expect.stringContaining(`profile-${suffix}`),
      name: "Andi",
      locale: "id",
      timezone: "UTC",
      preferences: { theme: "system", locale: "id" },
    });
    expect(response.body.user.emailVerifiedAt).toEqual(expect.any(String));
  });

  it("updates name, locale, and timezone and syncs preferences", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .set(headers())
      .send({ name: "Andi Baru", locale: "en", timezone: "America/New_York" });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      name: "Andi Baru",
      locale: "en",
      timezone: "America/New_York",
      preferences: { locale: "en" },
    });

    const stored = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { locale: true, preference: { select: { locale: true } } },
    });

    expect(stored.locale).toBe("en");
    expect(stored.preference?.locale).toBe("en");
  });

  it("persists theme preferences across reads", async () => {
    const updated = await request(app)
      .patch("/api/v1/users/me/preferences")
      .set(headers())
      .send({ theme: "dark", locale: "id" });

    expect(updated.status).toBe(200);
    expect(updated.body.user.preferences).toEqual({ theme: "dark", locale: "id" });

    const read = await request(app).get("/api/v1/users/me").set(headers());

    expect(read.body.user.preferences).toEqual({ theme: "dark", locale: "id" });
  });

  it("rejects invalid profile input", async () => {
    for (const body of [
      { timezone: "Mars/Olympus" },
      { locale: "fr" },
      { name: "x".repeat(121) },
      {},
      { theme: "neon" },
    ]) {
      const response = await request(app)
        .patch(body["theme"] ? "/api/v1/users/me/preferences" : "/api/v1/users/me")
        .set(headers())
        .send(body);

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toContain("application/problem+json");
    }
  });

  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/users/me");

    expect(response.status).toBe(401);
    expect(response.headers["content-type"]).toContain("application/problem+json");
  });
});
