import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
type Role = "owner" | "admin" | "member" | "viewer";

interface Actor {
  userId: string;
  token: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<Role, Actor>;
}

describe.skipIf(!hasDatabase)("reports integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Reports ${label} ${suffix}`,
        slug: `reports-${label}-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });

    organizationIds.push(organization.id);

    const actors = {} as TenantFixture["actors"];

    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      const user = await prisma.user.create({
        data: {
          email: `reports-${label}-${role}-${suffix}@${domain}`,
          name: `${label} ${role}`,
          emailVerifiedAt: new Date(),
        },
      });

      await prisma.membership.create({
        data: { organizationId: organization.id, userId: user.id, role, status: "active" },
      });
      actors[role] = { userId: user.id, token: await accessTokens.sign(user.id) };
    }

    return { organizationId: organization.id, actors };
  }

  function headers(tenant: TenantFixture, actor: Actor) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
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
    domain = `reports-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("returns accurate summary, workload, burndown, and throughput metrics", async () => {
    const tenant = await createTenant("flow");
    const owner = tenant.actors.owner;
    const project = await prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: "Report project",
        key: `RPT${suffix.slice(-5)}`,
        createdById: owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: "Board",
        createdById: owner.userId,
      },
    });
    const todo = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Todo",
        position: "i",
      },
    });
    const done = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Done",
        position: "j",
      },
    });
    const sprint = await prisma.sprint.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: "Sprint 1",
        status: "completed",
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-01-07T00:00:00.000Z"),
        createdById: owner.userId,
      },
    });
    const task = await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: todo.id,
        sprintId: sprint.id,
        type: "task",
        title: "Task",
        position: "i",
        dueDate: new Date("2025-01-01T00:00:00.000Z"),
        createdById: owner.userId,
      },
    });
    const bug = await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: done.id,
        sprintId: sprint.id,
        type: "bug",
        title: "Bug",
        position: "i",
        completedAt: new Date("2026-01-03T00:00:00.000Z"),
        createdById: owner.userId,
      },
    });
    await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: todo.id,
        type: "story",
        title: "Story",
        position: "j",
        createdById: owner.userId,
      },
    });
    const subtask = await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: todo.id,
        parentCardId: task.id,
        isSubtask: true,
        type: "task",
        title: "Subtask",
        position: "k",
        createdById: owner.userId,
      },
    });
    await prisma.cardAssignee.create({
      data: { organizationId: tenant.organizationId, cardId: task.id, userId: owner.userId },
    });
    await prisma.cardAssignee.create({
      data: { organizationId: tenant.organizationId, cardId: bug.id, userId: owner.userId },
    });
    await prisma.sprintSnapshot.create({
      data: {
        organizationId: tenant.organizationId,
        sprintId: sprint.id,
        snapshotDate: new Date("2026-01-01T00:00:00.000Z"),
        remainingPoints: 2,
        completedCards: 0,
        totalCards: 2,
      },
    });
    await prisma.sprintSnapshot.create({
      data: {
        organizationId: tenant.organizationId,
        sprintId: sprint.id,
        snapshotDate: new Date("2026-01-02T00:00:00.000Z"),
        remainingPoints: 1,
        completedCards: 1,
        totalCards: 2,
      },
    });

    const anonymous = await request(app).get(`/api/v1/projects/${project.id}/reports/summary`);
    expect(anonymous.status).toBe(401);

    const summary = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/summary`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(summary.status).toBe(200);
    expect(summary.body.summary.totals).toEqual({
      cards: 3,
      completed: 1,
      overdue: 1,
      unassigned: 1,
    });
    expect(summary.body.summary.byList).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ listId: todo.id, count: 2 }),
        expect.objectContaining({ listId: done.id, count: 1, completed: 1 }),
      ]),
    );
    expect(summary.body.summary.byType).toEqual(
      expect.arrayContaining([
        { type: "task", count: 1 },
        { type: "bug", count: 1 },
        { type: "story", count: 1 },
      ]),
    );
    expect(summary.body.summary.byAssignee[0]).toMatchObject({
      userId: owner.userId,
      count: 2,
      completed: 1,
    });

    const workload = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/workload`)
      .set(headers(tenant, tenant.actors.member));
    expect(workload.status).toBe(200);
    expect(workload.body.workload.members[0]).toMatchObject({
      userId: owner.userId,
      assigned: 2,
      completed: 1,
      overdue: 1,
      byType: { task: 1, bug: 1, story: 0 },
    });
    expect(workload.body.workload.unassigned).toBe(1);

    const burndown = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/burndown?sprintId=${sprint.id}`)
      .set(headers(tenant, tenant.actors.member));
    expect(burndown.status).toBe(200);
    expect(burndown.body.burndown.sprint).toMatchObject({ id: sprint.id, status: "completed" });
    expect(burndown.body.burndown.points).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: "2026-01-01", remaining: 2 }),
        expect.objectContaining({ date: "2026-01-02", remaining: 1 }),
      ]),
    );

    const throughput = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/throughput`)
      .set(headers(tenant, tenant.actors.member));
    expect(throughput.status).toBe(200);
    expect(throughput.body.throughput.sprints).toEqual([
      expect.objectContaining({ sprintId: sprint.id, completedCards: 1, totalCards: 2 }),
    ]);

    const invalidRange = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/summary?from=2026-02-01&to=2026-01-01`)
      .set(headers(tenant, tenant.actors.member));
    expect(invalidRange.status).toBe(400);
    expect(invalidRange.headers["content-type"]).toContain("application/problem+json");

    const foreign = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/summary`)
      .set(headers(tenant, tenant.actors.owner));
    expect(foreign.status).toBe(200);

    const otherTenant = await createTenant("other");
    const crossTenant = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/summary`)
      .set(headers(otherTenant, otherTenant.actors.owner));
    expect(crossTenant.status).toBe(404);

    expect(subtask.id).toBeTruthy();
  });

  it("filters by createdAt range", async () => {
    const tenant = await createTenant("range");
    const project = await prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: "Range project",
        key: `RNG${suffix.slice(-5)}`,
        createdById: tenant.actors.owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: "Board",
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
    await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: list.id,
        title: "Old",
        position: "i",
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        createdById: tenant.actors.owner.userId,
      },
    });

    const inRange = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/summary?from=2026-01-01&to=2026-01-31`)
      .set(headers(tenant, tenant.actors.owner));
    expect(inRange.body.summary.totals.cards).toBe(0);

    const all = await request(app)
      .get(`/api/v1/projects/${project.id}/reports/summary`)
      .set(headers(tenant, tenant.actors.owner));
    expect(all.body.summary.totals.cards).toBe(1);
  });
});
