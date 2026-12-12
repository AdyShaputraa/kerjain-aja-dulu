import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app";
import { createAccessTokenService, type AccessTokenService } from "../src/lib/access-token";

import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

interface Actor {
  userId: string;
  token: string;
}

interface Fixture {
  organizationId: string;
  projectId: string;
  boardId: string;
  cardId: string;
  actor: Actor;
}

describe.skipIf(!hasDatabase)("search integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let first: Fixture;
  let second: Fixture;
  const organizationIds: string[] = [];
  const userIds: string[] = [];

  async function createFixture(label: string): Promise<Fixture> {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const domain = "search.test";
    const organization = await prisma.organization.create({
      data: {
        name: `Search ${label} ${suffix}`,
        slug: `search-${label}-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });
    const user = await prisma.user.create({
      data: {
        email: `${label}-${suffix}@${domain}`,
        name: label,
        emailVerifiedAt: new Date(),
      },
    });
    const project = await prisma.project.create({
      data: {
        organizationId: organization.id,
        name: `Alpha Project ${label}`,
        key: `AL${Math.floor(Math.random() * 900 + 100)}`,
        description: `Rencana alpha untuk ${label}`,
        createdById: user.id,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: organization.id,
        projectId: project.id,
        name: `Alpha Board ${label}`,
        description: "Board alpha",
        createdById: user.id,
      },
    });
    const list = await prisma.list.create({
      data: { organizationId: organization.id, boardId: board.id, name: "Todo", position: "i" },
    });
    const card = await prisma.card.create({
      data: {
        organizationId: organization.id,
        boardId: board.id,
        listId: list.id,
        title: `Alpha Card ${label}`,
        description: "Detail alpha",
        position: "i",
        createdById: user.id,
      },
    });
    await prisma.membership.create({
      data: { organizationId: organization.id, userId: user.id, role: "member", status: "active" },
    });

    organizationIds.push(organization.id);
    userIds.push(user.id);

    return {
      organizationId: organization.id,
      projectId: project.id,
      boardId: board.id,
      cardId: card.id,
      actor: {
        userId: user.id,
        token: await accessTokens.sign(user.id),
      },
    };
  }

  function headers(fixture: Fixture) {
    return {
      Authorization: `Bearer ${fixture.actor.token}`,
      "X-Organization-Id": fixture.organizationId,
    };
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
    first = await createFixture("first");
    second = await createFixture("second");
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it("returns relevant results for all three types in one tenant", async () => {
    const startedAt = performance.now();
    const response = await request(app).get("/api/v1/search?q=alpha").set(headers(first));
    const duration = performance.now() - startedAt;

    expect(response.status).toBe(200);
    expect(duration).toBeLessThan(2_000);
    expect(response.body.results.map((result: { type: string }) => result.type)).toEqual(
      expect.arrayContaining(["project", "board", "card"]),
    );
    expect(
      response.body.results.every(
        (result: { projectId: string }) => result.projectId === first.projectId,
      ),
    ).toBe(true);
    expect(response.body.results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "project",
          title: expect.stringContaining("Alpha Project"),
          projectName: expect.stringContaining("Alpha Project"),
          updatedAt: expect.any(String),
        }),
      ]),
    );
  });

  it("never leaks results from another organization", async () => {
    const response = await request(app).get("/api/v1/search?q=alpha").set(headers(second));

    expect(response.status).toBe(200);
    expect(response.body.results).toHaveLength(3);
    expect(
      response.body.results.every(
        (result: { projectId: string }) => result.projectId === second.projectId,
      ),
    ).toBe(true);
    expect(
      response.body.results.some((result: { title: string }) => result.title.includes("first")),
    ).toBe(false);
  });

  it("filters by type and paginates with the rank cursor", async () => {
    const cards = await request(app)
      .get("/api/v1/search?q=alpha&type=card&limit=1")
      .set(headers(first));

    expect(cards.status).toBe(200);
    expect(cards.body.results).toHaveLength(1);
    expect(cards.body.results[0].type).toBe("card");
    expect(cards.body.nextCursor).toBeNull();

    const page = await request(app).get("/api/v1/search?q=alpha&limit=1").set(headers(first));

    expect(page.body.results).toHaveLength(1);
    expect(page.body.nextCursor).toEqual(expect.any(String));

    const next = await request(app)
      .get(`/api/v1/search?q=alpha&limit=1&cursor=${page.body.nextCursor}`)
      .set(headers(first));

    expect(next.status).toBe(200);
    expect(next.body.results).toHaveLength(1);
    expect(next.body.results[0].id).not.toBe(page.body.results[0].id);
  });

  it("matches mixed Indonesian and English terms", async () => {
    const response = await request(app).get("/api/v1/search?q=rencana%20alpha").set(headers(first));

    expect(response.status).toBe(200);
    expect(response.body.results[0]).toMatchObject({ type: "project" });
    expect(response.body.results).toHaveLength(1);
  });

  it("validates the query and requires authentication", async () => {
    for (const query of [
      "q=a",
      "q=",
      "q=alpha&type=comment",
      "q=alpha&limit=100",
      "q=alpha&cursor=bad",
    ]) {
      const response = await request(app).get(`/api/v1/search?${query}`).set(headers(first));

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toContain("application/problem+json");
    }

    const unauthenticated = await request(app).get("/api/v1/search?q=alpha");

    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.headers["content-type"]).toContain("application/problem+json");
  });
});
