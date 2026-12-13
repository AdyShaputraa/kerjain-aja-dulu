import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

type Role = "owner" | "admin" | "member" | "viewer";

interface Actor {
  userId: string;
  email: string;
  token: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<Role, Actor>;
}

interface BoardFixture {
  projectId: string;
  boardId: string;
  listId: string;
}

async function waitFor(check: () => Promise<boolean>, timeoutMs = 4000): Promise<void> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await check()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error("Timed out waiting for the expected condition.");
}

describe.skipIf(!hasDatabase)("sprints and backlog integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Sprints ${label} ${suffix}`,
        slug: `sprints-${label}-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });
    organizationIds.push(organization.id);

    const actors = {} as TenantFixture["actors"];

    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      const email = `${label}-${role}-${suffix}@${domain}`;
      const user = await prisma.user.create({
        data: { email, name: `${label} ${role}`, emailVerifiedAt: new Date() },
      });

      await prisma.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role,
          status: "active",
        },
      });

      actors[role] = { userId: user.id, email, token: await accessTokens.sign(user.id) };
    }

    return { organizationId: organization.id, actors };
  }

  async function createBoardFixture(
    tenant: TenantFixture,
    label: string,
    key: string,
  ): Promise<BoardFixture> {
    const project = await prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: `Project ${label}`,
        key,
        createdById: tenant.actors.owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: `Board ${label}`,
        createdById: tenant.actors.owner.userId,
      },
    });
    const list = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Todo",
        position: "i",
      },
    });

    return { projectId: project.id, boardId: board.id, listId: list.id };
  }

  function headers(tenant: TenantFixture, actor: Actor) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
  }

  async function createCard(
    tenant: TenantFixture,
    listId: string,
    title: string,
    type?: string,
  ): Promise<{ id: string; type: string }> {
    const response = await request(app)
      .post(`/api/v1/lists/${listId}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title, ...(type ? { type } : {}) });

    expect(response.status).toBe(201);

    return response.body.card as { id: string; type: string };
  }

  async function createSprint(
    tenant: TenantFixture,
    projectId: string,
    name: string,
    dates: { startDate?: string; endDate?: string } = {},
  ): Promise<{ id: string; status: string }> {
    const response = await request(app)
      .post(`/api/v1/projects/${projectId}/sprints`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name, ...dates });

    expect(response.status).toBe(201);

    return response.body.sprint as { id: string; status: string };
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }, { createAccessTokenService }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
      import("../src/lib/access-token"),
    ]);

    prisma = client;
    app = createApp({ rateLimiters: false });
    accessTokens = createAccessTokenService({
      secret: process.env["JWT_ACCESS_SECRET"] ?? "test-access-secret-at-least-32-characters",
    });
    suffix = `${Date.now()}`;
    domain = `sprints-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("runs the sprint lifecycle, backlog ordering, and card types", async () => {
    const tenant = await createTenant("flow");
    const fixture = await createBoardFixture(tenant, "Flow", "SPR1");

    const anonymous = await request(app).get(`/api/v1/projects/${fixture.projectId}/sprints`);
    expect(anonymous.status).toBe(401);

    const viewerCreate = await request(app)
      .post(`/api/v1/projects/${fixture.projectId}/sprints`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ name: "Viewer sprint" });
    expect(viewerCreate.status).toBe(403);

    const invalidType = await request(app)
      .post(`/api/v1/lists/${fixture.listId}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "Invalid type", type: "epic" });
    expect(invalidType.status).toBe(400);
    expect(invalidType.body).toMatchObject({
      title: "Validation Error",
      errors: [expect.objectContaining({ path: "type" })],
    });

    const story = await createCard(tenant, fixture.listId, "Story card", "story");
    expect(story.type).toBe("story");

    const invalidDates = await request(app)
      .post(`/api/v1/projects/${fixture.projectId}/sprints`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Bad dates", startDate: "2026-12-20", endDate: "2026-12-14" });
    expect(invalidDates.status).toBe(400);
    expect(invalidDates.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "endDate" })]),
    );

    const sprintOne = await createSprint(tenant, fixture.projectId, "Sprint 1", {
      startDate: "2026-12-14",
      endDate: "2026-12-20",
    });
    const sprintTwo = await createSprint(tenant, fixture.projectId, "Sprint 2");

    const started = await request(app)
      .post(`/api/v1/sprints/${sprintOne.id}/start`)
      .set(headers(tenant, tenant.actors.member))
      .send({});
    expect(started.status).toBe(200);
    expect(started.body.sprint.status).toBe("active");

    const secondStart = await request(app)
      .post(`/api/v1/sprints/${sprintTwo.id}/start`)
      .set(headers(tenant, tenant.actors.member))
      .send({});
    expect(secondStart.status).toBe(409);
    expect(secondStart.body).toMatchObject({ code: "SPRINT_ALREADY_ACTIVE" });

    await waitFor(async () => {
      const activities = await request(app)
        .get(`/api/v1/sprints/${sprintOne.id}/activities`)
        .set(headers(tenant, tenant.actors.member));

      return activities.body.activities.some(
        (entry: { verb: string }) => entry.verb === "sprint.started",
      );
    });

    const assigned = await request(app)
      .post(`/api/v1/cards/${story.id}/sprint`)
      .set(headers(tenant, tenant.actors.member))
      .send({ sprintId: sprintOne.id });
    expect(assigned.status).toBe(200);
    expect(assigned.body.card.sprintId).toBe(sprintOne.id);

    const board = await request(app)
      .get(`/api/v1/sprints/${sprintOne.id}/board`)
      .set(headers(tenant, tenant.actors.member));
    expect(board.status).toBe(200);
    expect(board.body.board.cards.map((card: { id: string }) => card.id)).toEqual([story.id]);

    const second = await createCard(tenant, fixture.listId, "Second backlog card");
    const third = await createCard(tenant, fixture.listId, "Third backlog card");

    const reordered = await request(app)
      .post(`/api/v1/cards/${third.id}/backlog/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ afterId: second.id });
    expect(reordered.status).toBe(200);

    const backlog = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/backlog`)
      .set(headers(tenant, tenant.actors.member));
    expect(backlog.status).toBe(200);
    const backlogIds = backlog.body.cards.map((card: { id: string }) => card.id);
    expect(backlogIds.indexOf(third.id)).toBeLessThan(backlogIds.indexOf(second.id));
    expect(backlogIds).not.toContain(story.id);

    const completed = await request(app)
      .post(`/api/v1/sprints/${sprintOne.id}/complete`)
      .set(headers(tenant, tenant.actors.member))
      .send({ carryOver: "backlog" });
    expect(completed.status).toBe(200);
    expect(completed.body.sprint.status).toBe("completed");

    const backlogAfter = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/backlog`)
      .set(headers(tenant, tenant.actors.member));
    expect(backlogAfter.body.cards.map((card: { id: string }) => card.id)).toContain(story.id);

    const sprintThree = await createSprint(tenant, fixture.projectId, "Sprint 3");
    const targetCard = await createCard(tenant, fixture.listId, "Carry me");

    await request(app)
      .post(`/api/v1/cards/${targetCard.id}/sprint`)
      .set(headers(tenant, tenant.actors.member))
      .send({ sprintId: sprintTwo.id });
    await request(app)
      .post(`/api/v1/sprints/${sprintTwo.id}/start`)
      .set(headers(tenant, tenant.actors.member))
      .send({});

    const carried = await request(app)
      .post(`/api/v1/sprints/${sprintTwo.id}/complete`)
      .set(headers(tenant, tenant.actors.member))
      .send({ carryOver: "sprint", carryOverSprintId: sprintThree.id });
    expect(carried.status).toBe(200);

    const sprintThreeBoard = await request(app)
      .get(`/api/v1/sprints/${sprintThree.id}/board`)
      .set(headers(tenant, tenant.actors.member));
    expect(sprintThreeBoard.body.board.cards.map((card: { id: string }) => card.id)).toContain(
      targetCard.id,
    );

    const deleted = await request(app)
      .delete(`/api/v1/sprints/${sprintThree.id}`)
      .set(headers(tenant, tenant.actors.member));
    expect(deleted.status).toBe(204);

    const backlogAfterDelete = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/backlog`)
      .set(headers(tenant, tenant.actors.member));
    expect(backlogAfterDelete.body.cards.map((card: { id: string }) => card.id)).toContain(
      targetCard.id,
    );
  });

  it("returns 404 for a project in another organization", async () => {
    const tenant = await createTenant("tenant-a");
    const foreign = await createTenant("tenant-b");
    const fixture = await createBoardFixture(tenant, "Tenant", "SPR2");

    const response = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/sprints`)
      .set(headers(foreign, foreign.actors.owner));

    expect(response.status).toBe(404);
  });

  it("only lets owners and admins delete planned sprints", async () => {
    const tenant = await createTenant("delete");
    const fixture = await createBoardFixture(tenant, "Delete", "SPR3");
    const sprint = await createSprint(tenant, fixture.projectId, "Planned sprint");

    const viewerDelete = await request(app)
      .delete(`/api/v1/sprints/${sprint.id}`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(viewerDelete.status).toBe(403);

    const memberDelete = await request(app)
      .delete(`/api/v1/sprints/${sprint.id}`)
      .set(headers(tenant, tenant.actors.member));
    expect(memberDelete.status).toBe(204);
  });
});
