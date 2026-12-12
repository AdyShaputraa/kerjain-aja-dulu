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

describe.skipIf(!hasDatabase)("collaboration integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Collab ${label} ${suffix}`,
        slug: `collab-${label}-${suffix}`,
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

  async function createCard(tenant: TenantFixture, listId: string): Promise<string> {
    const response = await request(app)
      .post(`/api/v1/lists/${listId}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "Collab card" });

    expect(response.status).toBe(201);

    return response.body.card.id as string;
  }

  async function waitForActivities(
    tenant: TenantFixture,
    cardId: string,
    minimum: number,
  ): Promise<Array<Record<string, unknown>>> {
    let last: Array<Record<string, unknown>> = [];

    for (let attempt = 0; attempt < 30; attempt += 1) {
      const response = await request(app)
        .get(`/api/v1/cards/${cardId}/activities`)
        .set(headers(tenant, tenant.actors.viewer));

      last = response.body.activities as Array<Record<string, unknown>>;

      if (last.length >= minimum) {
        return last;
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    return last;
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
    domain = `collab-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("creates, edits, moderates, and deletes comments with mentions", async () => {
    const tenant = await createTenant("comment");
    const foreign = await createTenant("comment-foreign");
    const fixture = await createBoardFixture(tenant, "Comment", "CMT1");
    const cardId = await createCard(tenant, fixture.listId);

    const anonymous = await request(app).get(`/api/v1/cards/${cardId}/comments`);
    expect(anonymous.status).toBe(401);

    const viewerCreate = await request(app)
      .post(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ body: "Viewer comment", mentions: [] });

    expect(viewerCreate.status).toBe(403);

    const invalid = await request(app)
      .post(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.member))
      .send({ body: "", mentions: [] });

    expect(invalid.status).toBe(400);
    expect(invalid.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "body" })]),
    );

    const foreignMention = await request(app)
      .post(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.member))
      .send({ body: "Hello outsider", mentions: [foreign.actors.member.userId] });

    expect(foreignMention.status).toBe(400);
    expect(foreignMention.body.code).toBe("MENTION_NOT_MEMBER");

    const created = await request(app)
      .post(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.member))
      .send({ body: "Hello @viewer", mentions: [tenant.actors.viewer.userId] });

    expect(created.status).toBe(201);
    expect(created.body.comment).toMatchObject({
      body: "Hello @viewer",
      mentions: [tenant.actors.viewer.userId],
      author: { id: tenant.actors.member.userId },
    });
    const commentId = created.body.comment.id as string;

    const listed = await request(app)
      .get(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(listed.status).toBe(200);
    expect(listed.body.comments).toHaveLength(1);

    const foreignUpdate = await request(app)
      .patch(`/api/v1/comments/${commentId}`)
      .set(headers(foreign, foreign.actors.owner))
      .send({ body: "Cross tenant" });

    expect(foreignUpdate.status).toBe(404);

    const memberHijack = await request(app)
      .patch(`/api/v1/comments/${commentId}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ body: "Admin edit" });

    expect(memberHijack.status).toBe(200);
    expect(memberHijack.body.comment.body).toBe("Admin edit");
    expect(memberHijack.body.comment.mentions).toEqual([tenant.actors.viewer.userId]);

    const authorEdit = await request(app)
      .patch(`/api/v1/comments/${commentId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ body: "Author edit", mentions: [] });

    expect(authorEdit.status).toBe(200);
    expect(authorEdit.body.comment.mentions).toEqual([]);

    const otherMemberEdit = await request(app)
      .patch(`/api/v1/comments/${commentId}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ body: "Nope" });

    expect(otherMemberEdit.status).toBe(403);

    const deleted = await request(app)
      .delete(`/api/v1/comments/${commentId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(deleted.status).toBe(204);

    const afterDelete = await request(app)
      .get(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(afterDelete.body.comments).toEqual([]);

    const deletedUpdate = await request(app)
      .patch(`/api/v1/comments/${commentId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ body: "Gone" });

    expect(deletedUpdate.status).toBe(404);
  });

  it("presigns, retries, lists, and downloads attachments with validation", async () => {
    const tenant = await createTenant("attachment");
    const foreign = await createTenant("attachment-foreign");
    const fixture = await createBoardFixture(tenant, "Attachment", "ATT1");
    const cardId = await createCard(tenant, fixture.listId);
    const input = {
      fileName: "report.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    };

    const viewerPresign = await request(app)
      .post(`/api/v1/cards/${cardId}/attachments/presign`)
      .set(headers(tenant, tenant.actors.viewer))
      .send(input);

    expect(viewerPresign.status).toBe(403);

    const invalidType = await request(app)
      .post(`/api/v1/cards/${cardId}/attachments/presign`)
      .set(headers(tenant, tenant.actors.member))
      .send({ ...input, fileName: "vector.svg", mimeType: "image/svg+xml" });

    expect(invalidType.status).toBe(400);

    const tooLarge = await request(app)
      .post(`/api/v1/cards/${cardId}/attachments/presign`)
      .set(headers(tenant, tenant.actors.member))
      .send({ ...input, sizeBytes: 26 * 1024 * 1024 });

    expect(tooLarge.status).toBe(400);

    const presigned = await request(app)
      .post(`/api/v1/cards/${cardId}/attachments/presign`)
      .set(headers(tenant, tenant.actors.member))
      .send(input);

    expect(presigned.status).toBe(201);
    expect(presigned.body).toMatchObject({
      attachment: {
        fileName: "report.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        status: "pending",
        uploader: { id: tenant.actors.member.userId },
      },
      method: "PUT",
      uploadUrl: expect.stringContaining("X-Amz-Signature"),
    });
    const attachmentId = presigned.body.attachment.id as string;

    const stored = await prisma.attachment.findUniqueOrThrow({
      where: { id: attachmentId },
      select: { storageKey: true },
    });

    expect(stored.storageKey).toContain(`organizations/${tenant.organizationId}/cards/${cardId}/`);
    expect(stored.storageKey).not.toContain("..");

    const retry = await request(app)
      .post(`/api/v1/cards/${cardId}/attachments/presign`)
      .set(headers(tenant, tenant.actors.member))
      .send({ ...input, attachmentId });

    expect(retry.status).toBe(201);
    expect(retry.body.attachment.id).toBe(attachmentId);
    await expect(prisma.attachment.count({ where: { cardId } })).resolves.toBe(1);

    const listed = await request(app)
      .get(`/api/v1/cards/${cardId}/attachments`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(listed.status).toBe(200);
    expect(listed.body.attachments).toEqual([]);

    const pendingDownload = await request(app)
      .get(`/api/v1/attachments/${attachmentId}/download`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(pendingDownload.status).toBe(404);

    await prisma.attachment.update({
      where: { id: attachmentId },
      data: { status: "ready" },
    });

    const readyListed = await request(app)
      .get(`/api/v1/cards/${cardId}/attachments`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(readyListed.body.attachments).toHaveLength(1);

    const download = await request(app)
      .get(`/api/v1/attachments/${attachmentId}/download`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(download.status).toBe(200);
    expect(download.body).toMatchObject({
      fileName: "report.pdf",
      url: expect.stringContaining("X-Amz-Signature"),
    });

    const foreignDownload = await request(app)
      .get(`/api/v1/attachments/${attachmentId}/download`)
      .set(headers(foreign, foreign.actors.owner));

    expect(foreignDownload.status).toBe(404);
  });

  it("records activity from domain events with cursor pagination", async () => {
    const tenant = await createTenant("activity");
    const foreign = await createTenant("activity-foreign");
    const fixture = await createBoardFixture(tenant, "Activity", "ACT1");
    const cardId = await createCard(tenant, fixture.listId);

    await request(app)
      .patch(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "Updated collab card" });

    const comment = await request(app)
      .post(`/api/v1/cards/${cardId}/comments`)
      .set(headers(tenant, tenant.actors.member))
      .send({ body: "Activity comment", mentions: [] });

    expect(comment.status).toBe(201);

    const activities = await waitForActivities(tenant, cardId, 3);
    const verbs = activities.map((activity) => activity["verb"]);

    expect(verbs).toEqual(
      expect.arrayContaining(["card.created", "card.updated", "comment.created"]),
    );

    const commentActivity = activities.find((activity) => activity["verb"] === "comment.created");

    expect(commentActivity).toMatchObject({
      cardId,
      actor: { id: tenant.actors.member.userId },
    });
    expect(commentActivity?.["metadata"]).not.toHaveProperty("body");

    const firstPage = await request(app)
      .get(`/api/v1/cards/${cardId}/activities?limit=1`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(firstPage.status).toBe(200);
    expect(firstPage.body.activities).toHaveLength(1);
    expect(firstPage.body.nextCursor).toEqual(expect.any(String));

    const secondPage = await request(app)
      .get(`/api/v1/cards/${cardId}/activities`)
      .query({ limit: 1, cursor: firstPage.body.nextCursor as string })
      .set(headers(tenant, tenant.actors.viewer));

    expect(secondPage.status).toBe(200);
    expect(secondPage.body.activities).toHaveLength(1);
    expect(secondPage.body.activities[0].id).not.toBe(firstPage.body.activities[0].id);

    const boardActivity = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/activities`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(boardActivity.status).toBe(200);
    expect(
      (boardActivity.body.activities as Array<{ verb: string }>).map((activity) => activity.verb),
    ).toEqual(expect.arrayContaining(["card.created"]));

    const invalidCursor = await request(app)
      .get(`/api/v1/cards/${cardId}/activities?cursor=nope`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(invalidCursor.status).toBe(400);
    expect(invalidCursor.body.code).toBe("INVALID_CURSOR");

    const foreignActivity = await request(app)
      .get(`/api/v1/cards/${cardId}/activities`)
      .set(headers(foreign, foreign.actors.owner));

    expect(foreignActivity.status).toBe(404);
  });
});
