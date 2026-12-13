import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../src/app";
import { createAccessTokenService, type AccessTokenService } from "../src/lib/access-token";
import { createDomainEventBus } from "../src/lib/domain-events";
import { createNotificationConsumer } from "../src/modules/notifications/notification.consumer";
import { runDueSoonNotifications } from "../src/modules/notifications/notification.due-date";
import { notificationServiceRepository } from "../src/modules/notifications/notification.repository";
import { createNotificationService } from "../src/modules/notifications/notification.service";
import { createProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import { createRbacPolicy } from "../src/modules/rbac/rbac.policy";
import { projectRbacRepository } from "../src/modules/rbac/rbac.repository";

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
  first: Actor;
  second: Actor;
  outsider: Actor;
  outsiderOrganizationId: string;
}

describe.skipIf(!hasDatabase)("notification integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let fixture: Fixture;
  let suffix: string;

  function headers(actor: Actor, organizationId = fixture.organizationId) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": organizationId,
    };
  }

  async function createNotificationFor(
    actor: Actor,
    input: {
      organizationId?: string;
      type?: "mention" | "assignment" | "comment" | "due_date";
      title?: string;
      cardId?: string | null;
      readAt?: Date | null;
    } = {},
  ) {
    return prisma.notification.create({
      data: {
        organizationId: input.organizationId ?? fixture.organizationId,
        userId: actor.userId,
        type: input.type ?? "mention",
        title: input.title ?? "Notification",
        body: "Body",
        data: {
          boardId: fixture.boardId,
          projectId: fixture.projectId,
          ...(input.cardId === null ? {} : { cardId: input.cardId ?? fixture.cardId }),
        },
        dedupeKey: crypto.randomUUID(),
        ...(input.readAt !== undefined ? { readAt: input.readAt } : {}),
      },
    });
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
    const domain = "notifications.test";
    const organization = await prisma.organization.create({
      data: {
        name: `Notifications ${suffix}`,
        slug: `notifications-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
        timezone: "Asia/Jakarta",
      },
    });
    const outsiderOrganization = await prisma.organization.create({
      data: {
        name: `Outsider ${suffix}`,
        slug: `outsider-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });
    const actor = async (label: string, organizationId: string): Promise<Actor> => {
      const user = await prisma.user.create({
        data: {
          email: `${label}-${suffix}@${domain}`,
          name: label,
          emailVerifiedAt: new Date(),
        },
      });

      await prisma.membership.create({
        data: { organizationId, userId: user.id, role: "member", status: "active" },
      });

      return { userId: user.id, token: await accessTokens.sign(user.id) };
    };
    const first = await actor("first", organization.id);
    const second = await actor("second", organization.id);
    const outsider = await actor("outsider", outsiderOrganization.id);
    const project = await prisma.project.create({
      data: {
        organizationId: organization.id,
        name: "Notifications project",
        key: "NTF",
        createdById: first.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: organization.id,
        projectId: project.id,
        name: "Notifications board",
        createdById: first.userId,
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
        title: "Fix login",
        position: "i",
        createdById: first.userId,
      },
    });

    fixture = {
      organizationId: organization.id,
      projectId: project.id,
      boardId: board.id,
      cardId: card.id,
      first,
      second,
      outsider,
      outsiderOrganizationId: outsiderOrganization.id,
    };
  });

  beforeEach(async () => {
    await prisma.notification.deleteMany({
      where: { organizationId: { in: [fixture.organizationId, fixture.outsiderOrganizationId] } },
    });
    await prisma.notificationPreference.deleteMany({
      where: { userId: { in: [fixture.first.userId, fixture.second.userId] } },
    });
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({
      where: { id: { in: [fixture.organizationId, fixture.outsiderOrganizationId] } },
    });
    await prisma.user.deleteMany({
      where: {
        id: { in: [fixture.first.userId, fixture.second.userId, fixture.outsider.userId] },
      },
    });
    await prisma.$disconnect();
  });

  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/notifications");

    expect(response.status).toBe(401);
    expect(response.headers["content-type"]).toContain("application/problem+json");
  });

  it("returns only the caller's notifications in the active organization", async () => {
    await createNotificationFor(fixture.first, { title: "First" });
    await createNotificationFor(fixture.first, { title: "Second" });
    await createNotificationFor(fixture.second, { title: "Second user" });
    await createNotificationFor(fixture.outsider, {
      title: "Other tenant",
      organizationId: fixture.outsiderOrganizationId,
    });

    const first = await request(app).get("/api/v1/notifications").set(headers(fixture.first));
    const second = await request(app).get("/api/v1/notifications").set(headers(fixture.second));

    expect(first.status).toBe(200);
    expect(first.body.notifications).toHaveLength(2);
    expect(first.body.unreadCount).toBe(2);
    expect(first.body.notifications.map((entry: { title: string }) => entry.title)).toEqual(
      expect.arrayContaining(["First", "Second"]),
    );
    expect(second.body.notifications).toHaveLength(1);
    expect(second.body.notifications[0].title).toBe("Second user");
    expect(first.body.notifications[0].targetAvailable).toBe(true);
  });

  it("paginates with an opaque cursor and validates the query", async () => {
    await createNotificationFor(fixture.first, { title: "One" });
    await createNotificationFor(fixture.first, { title: "Two" });
    await createNotificationFor(fixture.first, { title: "Three" });

    const page = await request(app)
      .get("/api/v1/notifications?limit=2")
      .set(headers(fixture.first));

    expect(page.status).toBe(200);
    expect(page.body.notifications).toHaveLength(2);
    expect(page.body.nextCursor).toEqual(expect.any(String));

    const next = await request(app)
      .get(`/api/v1/notifications?limit=2&cursor=${page.body.nextCursor}`)
      .set(headers(fixture.first));

    expect(next.status).toBe(200);
    expect(next.body.notifications).toHaveLength(1);
    expect(next.body.nextCursor).toBeNull();

    const unread = await request(app)
      .get("/api/v1/notifications?filter=unread")
      .set(headers(fixture.first));
    expect(unread.status).toBe(200);

    for (const query of ["cursor=invalid", "limit=100", "filter=read"]) {
      const response = await request(app)
        .get(`/api/v1/notifications?${query}`)
        .set(headers(fixture.first));

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toContain("application/problem+json");
    }
  });

  it("marks one notification read and hides another user's notification", async () => {
    const own = await createNotificationFor(fixture.first);
    const other = await createNotificationFor(fixture.second);

    const response = await request(app)
      .post(`/api/v1/notifications/${own.id}/read`)
      .set(headers(fixture.first));

    expect(response.status).toBe(200);
    expect(response.body.notification.readAt).toEqual(expect.any(String));

    const count = await request(app)
      .get("/api/v1/notifications/unread-count")
      .set(headers(fixture.first));
    expect(count.body.unreadCount).toBe(0);

    const forbidden = await request(app)
      .post(`/api/v1/notifications/${other.id}/read`)
      .set(headers(fixture.first));
    expect(forbidden.status).toBe(404);

    const idempotent = await request(app)
      .post(`/api/v1/notifications/${own.id}/read`)
      .set(headers(fixture.first));
    expect(idempotent.status).toBe(200);
  });

  it("marks all of the caller's notifications as read", async () => {
    await createNotificationFor(fixture.first);
    await createNotificationFor(fixture.first);
    await createNotificationFor(fixture.second);

    const response = await request(app)
      .post("/api/v1/notifications/read-all")
      .set(headers(fixture.first));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ updated: 2, unreadCount: 0 });

    const second = await request(app)
      .get("/api/v1/notifications/unread-count")
      .set(headers(fixture.second));
    expect(second.body.unreadCount).toBe(1);
  });

  it("flags notifications whose card was deleted", async () => {
    const extraCard = await prisma.card.create({
      data: {
        organizationId: fixture.organizationId,
        boardId: fixture.boardId,
        listId: (await prisma.list.findFirstOrThrow({ where: { boardId: fixture.boardId } })).id,
        title: "Deleted card",
        position: "j",
        createdById: fixture.first.userId,
      },
    });

    await createNotificationFor(fixture.first, { cardId: extraCard.id });
    await prisma.card.update({ where: { id: extraCard.id }, data: { deletedAt: new Date() } });

    const response = await request(app).get("/api/v1/notifications").set(headers(fixture.first));

    expect(response.status).toBe(200);
    expect(response.body.notifications[0].targetAvailable).toBe(false);
  });

  it("creates and updates notification preferences", async () => {
    const defaults = await request(app)
      .get("/api/v1/notification-preferences")
      .set(headers(fixture.first));

    expect(defaults.status).toBe(200);
    expect(defaults.body.preferences).toHaveLength(5);
    expect(defaults.body.preferences).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "mention", inApp: true, email: true }),
        expect.objectContaining({ type: "assignment", inApp: true, email: true }),
        expect.objectContaining({ type: "comment", inApp: true, email: true }),
        expect.objectContaining({ type: "due_date", inApp: true, email: true }),
        expect.objectContaining({ type: "sprint", inApp: true, email: true }),
      ]),
    );

    const updated = await request(app)
      .patch("/api/v1/notification-preferences")
      .set(headers(fixture.first))
      .send({ preferences: [{ type: "mention", email: false }] });

    expect(updated.status).toBe(200);

    const mention = updated.body.preferences.find(
      (preference: { type: string }) => preference.type === "mention",
    );
    expect(mention).toMatchObject({ inApp: true, email: false });

    for (const body of [
      { preferences: [] },
      { preferences: [{ type: "unknown", email: false }] },
      { preferences: [{ type: "mention" }] },
      {
        preferences: [
          { type: "mention", email: false },
          { type: "mention", inApp: false },
        ],
      },
    ]) {
      const invalid = await request(app)
        .patch("/api/v1/notification-preferences")
        .set(headers(fixture.first))
        .send(body);

      expect(invalid.status).toBe(400);
    }
  });

  it("rejects an organization header the caller does not belong to", async () => {
    await createNotificationFor(fixture.outsider, {
      organizationId: fixture.outsiderOrganizationId,
    });

    const response = await request(app)
      .get("/api/v1/notifications")
      .set(headers(fixture.first, fixture.outsiderOrganizationId));

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("ORGANIZATION_NOT_FOUND");
  });

  it("turns a due soon domain event into one notification per assignee", async () => {
    const list = await prisma.list.findFirstOrThrow({ where: { boardId: fixture.boardId } });
    const dueCard = await prisma.card.create({
      data: {
        organizationId: fixture.organizationId,
        boardId: fixture.boardId,
        listId: list.id,
        title: "Ship release",
        position: "due",
        dueDate: new Date("2026-12-14T12:00:00.000Z"),
        createdById: fixture.first.userId,
        assignees: {
          create: [{ userId: fixture.first.userId, organizationId: fixture.organizationId }],
        },
      },
    });
    const bus = createDomainEventBus();
    const authorizer = createProjectAuthorizer({
      repository: projectRbacRepository,
      policy: createRbacPolicy(),
    });
    const service = createNotificationService({
      repository: notificationServiceRepository,
      events: bus,
    });
    const consumer = createNotificationConsumer({
      repository: notificationServiceRepository,
      service,
      authorizer,
      events: bus,
      appUrl: "http://localhost:3000",
      logger: { warn: () => undefined },
    });
    const stop = consumer.start();

    try {
      await runDueSoonNotifications({
        repository: notificationServiceRepository,
        events: bus,
        now: () => new Date("2026-12-13T08:00:00.000Z"),
      });

      let dueRows: Awaited<ReturnType<typeof prisma.notification.findMany>> = [];

      for (let attempt = 0; attempt < 40; attempt += 1) {
        const rows = await prisma.notification.findMany({
          where: { userId: fixture.first.userId, type: "due_date" },
        });

        dueRows = rows.filter((row) => (row.data as { cardId?: string }).cardId === dueCard.id);

        if (dueRows.length > 0) {
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      expect(dueRows).toHaveLength(1);
      expect(dueRows[0]?.title).toContain("Ship release");

      await runDueSoonNotifications({
        repository: notificationServiceRepository,
        events: bus,
        now: () => new Date("2026-12-13T08:00:00.000Z"),
      });
      await new Promise((resolve) => setTimeout(resolve, 250));

      await expect(
        prisma.notification.count({
          where: {
            userId: fixture.first.userId,
            type: "due_date",
            dedupeKey: { startsWith: "card.due_soon:" },
          },
        }),
      ).resolves.toBe(1);
    } finally {
      stop();
    }
  });
});
