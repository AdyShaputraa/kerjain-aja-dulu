import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import type { Response } from "supertest";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

interface Actor {
  userId: string;
  email: string;
  token: string;
}

interface TenantFixture {
  label: string;
  organizationId: string;
  projectId: string;
  projectKey: string;
  boardId: string;
  listId: string;
  cardId: string;
  subtaskId: string;
  labelId: string;
  commentId: string;
  attachmentId: string;
  notificationId: string;
  secretName: string;
  cardTitle: string;
  commentBody: string;
  owner: Actor;
  member: Actor;
}

describe.skipIf(!hasDatabase)("tenant isolation matrix", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;
  let suffix: string;
  let domain: string;
  let keyCounter = 0;

  function headers(tenant: TenantFixture, actor: Actor = tenant.owner) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
  }

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Isolation ${label} ${suffix}`,
        slug: `matrix-${label}-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
        timezone: "Asia/Jakarta",
      },
    });
    const users: Record<"owner" | "member", Actor> = {} as Record<"owner" | "member", Actor>;

    for (const role of ["owner", "member"] as const) {
      const email = `${label}-${role}-${suffix}@${domain}`;
      const user = await prisma.user.create({
        data: { email, name: `${label} ${role}`, emailVerifiedAt: new Date() },
      });

      await prisma.membership.create({
        data: { organizationId: organization.id, userId: user.id, role, status: "active" },
      });

      users[role] = { userId: user.id, email, token: await accessTokens.sign(user.id) };
    }

    keyCounter += 1;

    const projectKey = `ISO${keyCounter}${suffix.slice(-3)}`.slice(0, 10).toUpperCase();
    const secretName = `Secret Project ${label} ${suffix}`;
    const cardTitle = `Alpha Secret Card ${label} ${suffix}${
      label === "alpha" ? " zephyrquasar" : ""
    }`;
    const commentBody = `Confidential comment ${label} ${suffix}`;
    const project = await prisma.project.create({
      data: { organizationId: organization.id, name: secretName, key: projectKey },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: organization.id,
        projectId: project.id,
        name: `Secret Board ${label}`,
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
        title: cardTitle,
        description: "Sensitive description",
        position: "i",
      },
    });
    const subtask = await prisma.card.create({
      data: {
        organizationId: organization.id,
        boardId: board.id,
        listId: list.id,
        parentCardId: card.id,
        isSubtask: true,
        title: `Secret subtask ${label}`,
        position: "j",
      },
    });
    const labelRecord = await prisma.label.create({
      data: {
        organizationId: organization.id,
        boardId: board.id,
        name: `Label ${label}`,
        color: "red",
      },
    });

    await prisma.cardLabel.create({
      data: { organizationId: organization.id, cardId: card.id, labelId: labelRecord.id },
    });

    const comment = await prisma.comment.create({
      data: {
        organizationId: organization.id,
        cardId: card.id,
        authorId: users.owner.userId,
        body: commentBody,
      },
    });
    const attachment = await prisma.attachment.create({
      data: {
        organizationId: organization.id,
        cardId: card.id,
        uploaderId: users.owner.userId,
        fileName: `secret-${label}.txt`,
        mimeType: "text/plain",
        sizeBytes: 42,
        storageKey: `organizations/${organization.id}/cards/${card.id}/secret-${label}.txt`,
        status: "ready",
      },
    });
    const notification = await prisma.notification.create({
      data: {
        organizationId: organization.id,
        userId: users.member.userId,
        type: "mention",
        title: `Secret notification ${label}`,
        body: `Confidential mention ${label}`,
        data: { boardId: board.id, cardId: card.id },
        dedupeKey: `isolation-${label}-${suffix}`,
      },
    });

    return {
      label,
      organizationId: organization.id,
      projectId: project.id,
      projectKey,
      boardId: board.id,
      listId: list.id,
      cardId: card.id,
      subtaskId: subtask.id,
      labelId: labelRecord.id,
      commentId: comment.id,
      attachmentId: attachment.id,
      notificationId: notification.id,
      secretName,
      cardTitle,
      commentBody,
      owner: users.owner,
      member: users.member,
    };
  }

  function expectHidden(response: Response, owner: TenantFixture): void {
    expect([403, 404], `expected denial, received ${response.status}`).toContain(response.status);

    const serialized = JSON.stringify({ body: response.body, headers: response.headers });

    expect(serialized).not.toContain(owner.organizationId);
    expect(serialized).not.toContain(owner.secretName);
    expect(serialized).not.toContain(owner.cardTitle);
    expect(serialized).not.toContain(owner.commentBody);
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
    domain = `matrix-${suffix}.test`;
    tenantA = await createTenant("alpha");
    tenantB = await createTenant("beta");
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({
      where: { id: { in: [tenantA?.organizationId, tenantB?.organizationId].filter(Boolean) } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("denies organization, member, and invitation access across tenants", async () => {
    const read = await request(app)
      .get("/api/v1/organizations/current")
      .set(headers(tenantB))
      .set("X-Organization-Id", tenantA.organizationId);

    expectHidden(read, tenantA);

    const members = await request(app)
      .get("/api/v1/organizations/current/members")
      .set(headers(tenantB))
      .set("X-Organization-Id", tenantA.organizationId);

    expectHidden(members, tenantA);

    const patch = await request(app)
      .patch("/api/v1/organizations/current")
      .set(headers(tenantB))
      .set("X-Organization-Id", tenantA.organizationId)
      .send({ name: "Hijacked" });

    expectHidden(patch, tenantA);

    const invite = await request(app)
      .post("/api/v1/organizations/current/invitations")
      .set(headers(tenantB))
      .set("X-Organization-Id", tenantA.organizationId)
      .send({ email: `outsider-${suffix}@${domain}`, role: "viewer" });

    expectHidden(invite, tenantA);

    const invitation = await prisma.invitation.create({
      data: {
        organizationId: tenantA.organizationId,
        email: `pending-${suffix}@${domain}`,
        role: "viewer",
        tokenHash: `hash-${suffix}`,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const revoke = await request(app)
      .delete(`/api/v1/organizations/current/invitations/${invitation.id}`)
      .set(headers(tenantB));

    expectHidden(revoke, tenantA);
    await expect(
      prisma.organization.findUniqueOrThrow({
        where: { id: tenantA.organizationId },
        select: { name: true },
      }),
    ).resolves.toEqual({ name: `Isolation alpha ${suffix}` });
  });

  it("hides projects and project boards from another tenant", async () => {
    const cases = [
      request(app).get(`/api/v1/projects/${tenantA.projectId}`).set(headers(tenantB)),
      request(app)
        .patch(`/api/v1/projects/${tenantA.projectId}`)
        .set(headers(tenantB))
        .send({ name: "Hijacked" }),
      request(app)
        .post(`/api/v1/projects/${tenantA.projectId}/archive`)
        .set(headers(tenantB))
        .send({ archived: true }),
      request(app)
        .post(`/api/v1/projects/${tenantA.projectId}/favorite`)
        .set(headers(tenantB))
        .send({ favorite: true }),
      request(app).delete(`/api/v1/projects/${tenantA.projectId}`).set(headers(tenantB)),
      request(app).get(`/api/v1/projects/${tenantA.projectId}/boards`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/projects/${tenantA.projectId}/boards`)
        .set(headers(tenantB))
        .send({ name: "Hijacked board" }),
      request(app).get(`/api/v1/projects/${tenantA.projectId}/access`).set(headers(tenantB)),
      request(app)
        .put(`/api/v1/projects/${tenantA.projectId}/access/${tenantB.member.userId}`)
        .set(headers(tenantB))
        .send({ role: "viewer" }),
      request(app)
        .delete(`/api/v1/projects/${tenantA.projectId}/access/${tenantB.member.userId}`)
        .set(headers(tenantB)),
    ];

    for (const response of await Promise.all(cases)) {
      expectHidden(response, tenantA);
    }

    const list = await request(app).get("/api/v1/projects").set(headers(tenantB));

    expect(list.status).toBe(200);
    expect(list.body.projects.map((project: { id: string }) => project.id)).toEqual([
      tenantB.projectId,
    ]);
    expect(JSON.stringify(list.body)).not.toContain(tenantA.projectId);
    await expect(
      prisma.project.findUniqueOrThrow({
        where: { id: tenantA.projectId },
        select: { name: true, archivedAt: true, deletedAt: true },
      }),
    ).resolves.toEqual({ name: tenantA.secretName, archivedAt: null, deletedAt: null });
  });

  it("hides boards, snapshots, labels, activity, and presence across tenants", async () => {
    const ownSnapshot = await request(app)
      .get(`/api/v1/boards/${tenantA.boardId}/snapshot`)
      .set(headers(tenantA));

    expect(ownSnapshot.status).toBe(200);
    expect(ownSnapshot.headers["etag"]).toEqual(expect.any(String));

    const cases = [
      request(app).get(`/api/v1/boards/${tenantA.boardId}`).set(headers(tenantB)),
      request(app)
        .get(`/api/v1/boards/${tenantA.boardId}/snapshot`)
        .set(headers(tenantB))
        .set("If-None-Match", ownSnapshot.headers["etag"] as string),
      request(app)
        .patch(`/api/v1/boards/${tenantA.boardId}`)
        .set(headers(tenantB))
        .send({ name: "Hijacked" }),
      request(app)
        .post(`/api/v1/boards/${tenantA.boardId}/archive`)
        .set(headers(tenantB))
        .send({ archived: true }),
      request(app)
        .post(`/api/v1/boards/${tenantA.boardId}/favorite`)
        .set(headers(tenantB))
        .send({ favorite: true }),
      request(app).delete(`/api/v1/boards/${tenantA.boardId}`).set(headers(tenantB)),
      request(app).get(`/api/v1/boards/${tenantA.boardId}/lists`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/boards/${tenantA.boardId}/lists`)
        .set(headers(tenantB))
        .send({ name: "Hijacked list" }),
      request(app).get(`/api/v1/boards/${tenantA.boardId}/labels`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/boards/${tenantA.boardId}/labels`)
        .set(headers(tenantB))
        .send({ name: "Hijacked", color: "red" }),
      request(app).get(`/api/v1/boards/${tenantA.boardId}/activities`).set(headers(tenantB)),
      request(app).get(`/api/v1/boards/${tenantA.boardId}/presence`).set(headers(tenantB)),
    ];

    for (const response of await Promise.all(cases)) {
      expectHidden(response, tenantA);
    }

    const ownBoard = await request(app)
      .get(`/api/v1/boards/${tenantB.boardId}/snapshot`)
      .set(headers(tenantB))
      .set("If-None-Match", ownSnapshot.headers["etag"] as string);

    expect(ownBoard.status).toBe(200);
    expect(ownBoard.body.snapshot.board.id).toBe(tenantB.boardId);
    expect(JSON.stringify(ownBoard.body)).not.toContain(tenantA.boardId);
  });

  it("hides lists and cards from another tenant", async () => {
    const cases = [
      request(app)
        .patch(`/api/v1/lists/${tenantA.listId}`)
        .set(headers(tenantB))
        .send({ name: "Hijacked" }),
      request(app)
        .post(`/api/v1/lists/${tenantA.listId}/move`)
        .set(headers(tenantB))
        .send({ afterId: null }),
      request(app).delete(`/api/v1/lists/${tenantA.listId}`).set(headers(tenantB)),
      request(app).get(`/api/v1/lists/${tenantA.listId}/cards`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/lists/${tenantA.listId}/cards`)
        .set(headers(tenantB))
        .send({ title: "Hijacked card" }),
      request(app).get(`/api/v1/cards/${tenantA.cardId}`).set(headers(tenantB)),
      request(app)
        .patch(`/api/v1/cards/${tenantA.cardId}`)
        .set(headers(tenantB))
        .send({ title: "Hijacked" }),
      request(app).delete(`/api/v1/cards/${tenantA.cardId}`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/move`)
        .set(headers(tenantB))
        .send({ listId: tenantB.listId }),
      request(app)
        .put(`/api/v1/cards/${tenantA.cardId}/assignees`)
        .set(headers(tenantB))
        .send({ userIds: [tenantB.member.userId] }),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/assignees/${tenantB.member.userId}`)
        .set(headers(tenantB)),
      request(app)
        .delete(`/api/v1/cards/${tenantA.cardId}/assignees/${tenantA.owner.userId}`)
        .set(headers(tenantB)),
      request(app).get(`/api/v1/cards/${tenantA.subtaskId}/subtasks`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/subtasks`)
        .set(headers(tenantB))
        .send({ title: "Hijacked subtask" }),
    ];

    for (const response of await Promise.all(cases)) {
      expectHidden(response, tenantA);
    }

    await expect(
      prisma.card.findUniqueOrThrow({
        where: { id: tenantA.cardId },
        select: { title: true, deletedAt: true, listId: true },
      }),
    ).resolves.toEqual({ title: tenantA.cardTitle, deletedAt: null, listId: tenantA.listId });
    await expect(
      prisma.list.findUniqueOrThrow({
        where: { id: tenantA.listId },
        select: { name: true, archivedAt: true },
      }),
    ).resolves.toEqual({ name: "Todo", archivedAt: null });
  });

  it("hides comments, checklists, labels, and attachments from another tenant", async () => {
    const cases = [
      request(app).get(`/api/v1/cards/${tenantA.cardId}/comments`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/comments`)
        .set(headers(tenantB))
        .send({ body: "Hijacked comment", mentions: [] }),
      request(app)
        .patch(`/api/v1/comments/${tenantA.commentId}`)
        .set(headers(tenantB))
        .send({ body: "Hijacked" }),
      request(app).delete(`/api/v1/comments/${tenantA.commentId}`).set(headers(tenantB)),
      request(app).get(`/api/v1/cards/${tenantA.cardId}/checklist-items`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/checklist-items`)
        .set(headers(tenantB))
        .send({ content: "Hijacked item" }),
      request(app)
        .patch(`/api/v1/labels/${tenantA.labelId}`)
        .set(headers(tenantB))
        .send({ name: "Hijacked" }),
      request(app).delete(`/api/v1/labels/${tenantA.labelId}`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/labels/${tenantA.labelId}`)
        .set(headers(tenantB)),
      request(app)
        .delete(`/api/v1/cards/${tenantA.cardId}/labels/${tenantA.labelId}`)
        .set(headers(tenantB)),
      request(app).get(`/api/v1/cards/${tenantA.cardId}/attachments`).set(headers(tenantB)),
      request(app)
        .post(`/api/v1/cards/${tenantA.cardId}/attachments/presign`)
        .set(headers(tenantB))
        .send({ fileName: "hijack.txt", mimeType: "text/plain", sizeBytes: 10 }),
      request(app)
        .get(`/api/v1/attachments/${tenantA.attachmentId}/download`)
        .set(headers(tenantB)),
      request(app).delete(`/api/v1/attachments/${tenantA.attachmentId}`).set(headers(tenantB)),
    ];

    for (const response of await Promise.all(cases)) {
      expectHidden(response, tenantA);
    }

    await expect(
      prisma.comment.findUniqueOrThrow({
        where: { id: tenantA.commentId },
        select: { body: true, deletedAt: true },
      }),
    ).resolves.toEqual({ body: tenantA.commentBody, deletedAt: null });
    await expect(
      prisma.attachment.findUniqueOrThrow({
        where: { id: tenantA.attachmentId },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "ready" });
  });

  it("scopes notifications and search results to the active tenant", async () => {
    const markRead = await request(app)
      .post(`/api/v1/notifications/${tenantA.notificationId}/read`)
      .set(headers(tenantB));

    expectHidden(markRead, tenantA);

    const notifications = await request(app).get("/api/v1/notifications").set(headers(tenantB));

    expect(notifications.status).toBe(200);
    expect(JSON.stringify(notifications.body)).not.toContain(tenantA.notificationId);
    expect(notifications.body.notifications).toEqual([]);

    const shared = await request(app)
      .get("/api/v1/search")
      .query({ q: "secret" })
      .set(headers(tenantB));

    expect(shared.status).toBe(200);
    expect(JSON.stringify(shared.body)).not.toContain(tenantA.projectId);
    expect(JSON.stringify(shared.body)).not.toContain(tenantA.boardId);
    expect(JSON.stringify(shared.body)).not.toContain(tenantA.cardId);
    expect(JSON.stringify(shared.body)).not.toContain(tenantA.organizationId);

    const unique = await request(app)
      .get("/api/v1/search")
      .query({ q: "zephyrquasar" })
      .set(headers(tenantB));

    expect(unique.status).toBe(200);
    expect(unique.body.results).toEqual([]);

    await expect(
      prisma.notification.findUniqueOrThrow({
        where: { id: tenantA.notificationId },
        select: { readAt: true },
      }),
    ).resolves.toEqual({ readAt: null });
  });
});
