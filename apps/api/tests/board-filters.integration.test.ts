import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../src/app";
import { createAccessTokenService, type AccessTokenService } from "../src/lib/access-token";

import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

interface Fixture {
  organizationId: string;
  projectId: string;
  boardId: string;
  labelAId: string;
  labelBId: string;
  cards: { overdue: string; today: string; week: string; none: string };
  owner: { userId: string; token: string };
  member: { userId: string; token: string };
  viewer: { userId: string; token: string };
  foreignLabelId: string;
  foreignUserId: string;
}

describe.skipIf(!hasDatabase)("board filter integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let fixture: Fixture;
  const organizationIds: string[] = [];
  const userIds: string[] = [];

  function headers(actor: { token: string }) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": fixture.organizationId,
    };
  }

  async function snapshot(query = "", actor = fixture.member) {
    return request(app)
      .get(`/api/v1/boards/${fixture.boardId}/snapshot${query}`)
      .set(headers(actor));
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

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const domain = "filters.test";
    const organization = await prisma.organization.create({
      data: {
        name: `Filters ${suffix}`,
        slug: `filters-${suffix}`,
        allowedEmailDomains: [domain],
        timezone: "UTC",
      },
    });
    const users: Record<"owner" | "member" | "viewer", { userId: string; token: string }> =
      {} as Record<"owner" | "member" | "viewer", { userId: string; token: string }>;

    for (const role of ["owner", "member", "viewer"] as const) {
      const user = await prisma.user.create({
        data: {
          email: `${role}-${suffix}@${domain}`,
          name: role,
          emailVerifiedAt: new Date(),
        },
      });

      await prisma.membership.create({
        data: { organizationId: organization.id, userId: user.id, role, status: "active" },
      });
      users[role] = { userId: user.id, token: await accessTokens.sign(user.id) };
    }

    const foreignOrganization = await prisma.organization.create({
      data: {
        name: `Foreign ${suffix}`,
        slug: `foreign-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });
    const foreignUser = await prisma.user.create({
      data: { email: `foreign-${suffix}@${domain}`, emailVerifiedAt: new Date() },
    });
    const foreignProject = await prisma.project.create({
      data: {
        organizationId: foreignOrganization.id,
        name: "Foreign",
        key: "FRN",
      },
    });
    const foreignBoard = await prisma.board.create({
      data: {
        organizationId: foreignOrganization.id,
        projectId: foreignProject.id,
        name: "Foreign board",
      },
    });
    const foreignLabel = await prisma.label.create({
      data: {
        organizationId: foreignOrganization.id,
        boardId: foreignBoard.id,
        name: "Foreign label",
        color: "red",
      },
    });

    const project = await prisma.project.create({
      data: {
        organizationId: organization.id,
        name: "Filters project",
        key: "FLT",
        createdById: users.owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: organization.id,
        projectId: project.id,
        name: "Filters board",
        createdById: users.owner.userId,
      },
    });
    const list = await prisma.list.create({
      data: { organizationId: organization.id, boardId: board.id, name: "Todo", position: "i" },
    });
    const labelA = await prisma.label.create({
      data: {
        organizationId: organization.id,
        boardId: board.id,
        name: "Alpha",
        color: "blue",
      },
    });
    const labelB = await prisma.label.create({
      data: {
        organizationId: organization.id,
        boardId: board.id,
        name: "Beta",
        color: "green",
      },
    });
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const card = async (
      title: string,
      position: string,
      dueDate: Date | null,
      assignees: string[],
    ) =>
      prisma.card.create({
        data: {
          organizationId: organization.id,
          boardId: board.id,
          listId: list.id,
          title,
          position,
          dueDate,
          createdById: users.owner.userId,
          assignees: {
            create: assignees.map((userId) => ({ userId, organizationId: organization.id })),
          },
        },
      });
    const overdue = await card("Overdue", "i", new Date(startOfToday.getTime() - 1), [
      users.member.userId,
    ]);
    const today = await card("Today", "j", new Date(startOfToday.getTime() + 12 * 60 * 60 * 1000), [
      users.member.userId,
      users.owner.userId,
    ]);
    const week = await card(
      "This week",
      "k",
      new Date(startOfToday.getTime() + 3 * 24 * 60 * 60 * 1000),
      [],
    );
    const none = await card("No due date", "l", null, [users.owner.userId]);

    await prisma.cardLabel.createMany({
      data: [
        { cardId: overdue.id, labelId: labelA.id, organizationId: organization.id },
        { cardId: today.id, labelId: labelA.id, organizationId: organization.id },
        { cardId: today.id, labelId: labelB.id, organizationId: organization.id },
        { cardId: week.id, labelId: labelB.id, organizationId: organization.id },
      ],
    });

    organizationIds.push(organization.id, foreignOrganization.id);
    userIds.push(users.owner.userId, users.member.userId, users.viewer.userId, foreignUser.id);

    fixture = {
      organizationId: organization.id,
      projectId: project.id,
      boardId: board.id,
      labelAId: labelA.id,
      labelBId: labelB.id,
      cards: {
        overdue: overdue.id,
        today: today.id,
        week: week.id,
        none: none.id,
      },
      owner: users.owner,
      member: users.member,
      viewer: users.viewer,
      foreignLabelId: foreignLabel.id,
      foreignUserId: foreignUser.id,
    };
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it("filters by assignee, label, and their combination", async () => {
    const byAssignee = await snapshot(`?assignee=${fixture.member.userId}`);
    const byLabel = await snapshot(`?label=${fixture.labelAId}`);
    const combined = await snapshot(`?assignee=${fixture.member.userId}&label=${fixture.labelAId}`);
    const narrow = await snapshot(`?assignee=${fixture.member.userId}&label=${fixture.labelBId}`);

    expect(byAssignee.status).toBe(200);
    expect(byAssignee.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual(
      expect.arrayContaining([fixture.cards.overdue, fixture.cards.today]),
    );
    expect(byAssignee.body.snapshot.cards).toHaveLength(2);
    expect(byLabel.body.snapshot.cards).toHaveLength(2);
    expect(combined.body.snapshot.cards).toHaveLength(2);
    expect(narrow.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([
      fixture.cards.today,
    ]);
    expect(narrow.body.snapshot.lists).toHaveLength(1);
  });

  it("filters overdue, today, week, and cards without a due date", async () => {
    const overdue = await snapshot("?due=overdue");
    const today = await snapshot("?due=today");
    const week = await snapshot("?due=week");
    const none = await snapshot("?due=none");

    expect(overdue.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([
      fixture.cards.overdue,
    ]);
    expect(today.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([
      fixture.cards.today,
    ]);
    expect(week.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual(
      expect.arrayContaining([fixture.cards.today, fixture.cards.week]),
    );
    expect(week.body.snapshot.cards).toHaveLength(2);
    expect(none.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([
      fixture.cards.none,
    ]);
  });

  it("returns an empty card array when no card matches but keeps the board", async () => {
    const response = await snapshot(`?assignee=${fixture.viewer.userId}&label=${fixture.labelAId}`);

    expect(response.status).toBe(200);
    expect(response.body.snapshot.cards).toEqual([]);
    expect(response.body.snapshot.lists).toHaveLength(1);
    expect(response.body.snapshot.board.id).toBe(fixture.boardId);
  });

  it("changes the ETag when filters change and works for viewers", async () => {
    const all = await snapshot("", fixture.viewer);
    const filtered = await snapshot(`?assignee=${fixture.member.userId}`, fixture.viewer);

    expect(all.status).toBe(200);
    expect(filtered.status).toBe(200);
    expect(all.headers["etag"]).not.toBe(filtered.headers["etag"]);
    expect(filtered.body.snapshot.cards).toHaveLength(2);
  });

  it("rejects invalid, foreign, and unknown filter ids", async () => {
    for (const query of [
      "?assignee=not-a-uuid",
      `?assignee=${fixture.foreignUserId}`,
      `?label=${fixture.foreignLabelId}`,
      "?due=next-month",
    ]) {
      const response = await snapshot(query);

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toContain("application/problem+json");
    }

    const unauthenticated = await request(app).get(
      `/api/v1/boards/${fixture.boardId}/snapshot?assignee=${fixture.member.userId}`,
    );

    expect(unauthenticated.status).toBe(401);
  });
});
