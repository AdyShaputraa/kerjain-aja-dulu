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
  otherListId: string;
}

describe.skipIf(!hasDatabase)("card details integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Details ${label} ${suffix}`,
        slug: `details-${label}-${suffix}`,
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
    const otherList = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Doing",
        position: "j",
      },
    });

    return { projectId: project.id, boardId: board.id, listId: list.id, otherListId: otherList.id };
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
      .send({ title: "Parent card" });

    expect(response.status).toBe(201);

    return response.body.card.id as string;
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
    domain = `details-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("reads and updates card title, sanitized-safe markdown, and due dates", async () => {
    const tenant = await createTenant("detail");
    const foreign = await createTenant("detail-foreign");
    const fixture = await createBoardFixture(tenant, "Detail", "DTL1");
    const foreignFixture = await createBoardFixture(foreign, "Foreign", "DTL1");
    const cardId = await createCard(tenant, fixture.listId);

    const anonymous = await request(app).get(`/api/v1/cards/${cardId}`);
    expect(anonymous.status).toBe(401);

    const detail = await request(app)
      .get(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(detail.status).toBe(200);
    expect(detail.body.card).toMatchObject({
      id: cardId,
      title: "Parent card",
      labels: [],
      assignees: [],
      checklistItems: [],
      subtasks: [],
      parentCardId: null,
      isSubtask: false,
      completedAt: null,
    });

    const markdown = `# Plan\n\n<script>alert("x")</script>\n\n[link](https://example.com)`;
    const updated = await request(app)
      .patch(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({
        title: "  Updated title  ",
        description: markdown,
        dueDate: "2026-12-31T16:59:59.999Z",
      });

    expect(updated.status).toBe(200);
    expect(updated.body.card).toMatchObject({
      title: "Updated title",
      description: markdown,
      dueDate: "2026-12-31T16:59:59.999Z",
    });

    const tooLong = await request(app)
      .patch(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ description: "x".repeat(20001) });

    expect(tooLong.status).toBe(400);
    expect(tooLong.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "description" })]),
    );

    const viewerUpdate = await request(app)
      .patch(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ title: "Nope" });

    expect(viewerUpdate.status).toBe(403);

    const foreignRead = await request(app)
      .get(`/api/v1/cards/${cardId}`)
      .set(headers(foreign, foreign.actors.owner));

    expect(foreignRead.status).toBe(404);
    expect(foreignFixture.boardId).not.toBe(fixture.boardId);

    const cleared = await request(app)
      .patch(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ dueDate: null });

    expect(cleared.body.card.dueDate).toBeNull();
  });

  it("manages assignees with membership validation", async () => {
    const tenant = await createTenant("assignee");
    const foreign = await createTenant("assignee-foreign");
    const fixture = await createBoardFixture(tenant, "Assignee", "ASG1");
    const cardId = await createCard(tenant, fixture.listId);
    const member = tenant.actors.member;
    const viewer = tenant.actors.viewer;

    const replace = await request(app)
      .put(`/api/v1/cards/${cardId}/assignees`)
      .set(headers(tenant, tenant.actors.member))
      .send({ userIds: [member.userId, viewer.userId] });

    expect(replace.status).toBe(200);
    expect(replace.body.card.assignees).toHaveLength(2);

    const removed = await request(app)
      .delete(`/api/v1/cards/${cardId}/assignees/${viewer.userId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(removed.status).toBe(200);
    expect(
      removed.body.card.assignees.map((assignee: { userId: string }) => assignee.userId),
    ).toEqual([member.userId]);

    const added = await request(app)
      .post(`/api/v1/cards/${cardId}/assignees/${viewer.userId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(added.status).toBe(200);
    expect(added.body.card.assignees).toHaveLength(2);

    const outsider = await request(app)
      .post(`/api/v1/cards/${cardId}/assignees/${foreign.actors.member.userId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(outsider.status).toBe(400);
    expect(outsider.body.code).toBe("ASSIGNEE_NOT_MEMBER");

    const viewerChange = await request(app)
      .put(`/api/v1/cards/${cardId}/assignees`)
      .set(headers(tenant, viewer))
      .send({ userIds: [] });

    expect(viewerChange.status).toBe(403);

    const duplicates = await request(app)
      .put(`/api/v1/cards/${cardId}/assignees`)
      .set(headers(tenant, tenant.actors.member))
      .send({ userIds: [member.userId, member.userId] });

    expect(duplicates.status).toBe(400);
  });

  it("manages board labels and card label assignment", async () => {
    const tenant = await createTenant("label");
    const foreign = await createTenant("label-foreign");
    const fixture = await createBoardFixture(tenant, "Label", "LBL1");
    const otherBoard = await createBoardFixture(tenant, "Other label", "LBL2");
    const cardId = await createCard(tenant, fixture.listId);

    const created = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/labels`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Bug", color: "red" });

    expect(created.status).toBe(201);
    const labelId = created.body.label.id as string;

    const duplicate = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/labels`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Bug", color: "blue" });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("LABEL_NAME_TAKEN");

    const invalidColor = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/labels`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Invalid", color: "not-a-color" });

    expect(invalidColor.status).toBe(400);

    const assigned = await request(app)
      .post(`/api/v1/cards/${cardId}/labels/${labelId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(assigned.status).toBe(204);

    const detail = await request(app)
      .get(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(detail.body.card.labels).toEqual([
      expect.objectContaining({ id: labelId, name: "Bug", color: "red" }),
    ]);

    const otherBoardLabel = await request(app)
      .post(`/api/v1/boards/${otherBoard.boardId}/labels`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Other", color: "#112233" });

    expect(otherBoardLabel.status).toBe(201);

    const mismatch = await request(app)
      .post(`/api/v1/cards/${cardId}/labels/${otherBoardLabel.body.label.id}`)
      .set(headers(tenant, tenant.actors.member));

    expect(mismatch.status).toBe(400);
    expect(mismatch.body.code).toBe("LABEL_BOARD_MISMATCH");

    const updated = await request(app)
      .patch(`/api/v1/labels/${labelId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Defect", color: "#ff0000" });

    expect(updated.status).toBe(200);
    expect(updated.body.label).toMatchObject({ name: "Defect", color: "#ff0000" });

    const removed = await request(app)
      .delete(`/api/v1/cards/${cardId}/labels/${labelId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(removed.status).toBe(204);

    const deleted = await request(app)
      .delete(`/api/v1/labels/${labelId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(deleted.status).toBe(204);

    const viewerCreate = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/labels`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ name: "Nope", color: "red" });

    expect(viewerCreate.status).toBe(403);

    const foreignAssign = await request(app)
      .post(`/api/v1/cards/${cardId}/labels/${labelId}`)
      .set(headers(foreign, foreign.actors.owner));

    expect(foreignAssign.status).toBe(404);
  });

  it("manages checklist items with reordering and progress", async () => {
    const tenant = await createTenant("checklist");
    const foreign = await createTenant("checklist-foreign");
    const fixture = await createBoardFixture(tenant, "Checklist", "CHK1");
    const cardId = await createCard(tenant, fixture.listId);

    const first = await request(app)
      .post(`/api/v1/cards/${cardId}/checklist-items`)
      .set(headers(tenant, tenant.actors.member))
      .send({ content: "First" });
    const second = await request(app)
      .post(`/api/v1/cards/${cardId}/checklist-items`)
      .set(headers(tenant, tenant.actors.member))
      .send({ content: "Second" });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.item.position < second.body.item.position).toBe(true);

    const completed = await request(app)
      .patch(`/api/v1/checklist-items/${first.body.item.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ completed: true });

    expect(completed.status).toBe(200);
    expect(completed.body.item.completedAt).toEqual(expect.any(String));

    const moved = await request(app)
      .post(`/api/v1/checklist-items/${second.body.item.id}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ afterId: first.body.item.id });

    expect(moved.status).toBe(200);
    expect(moved.body.item.position < first.body.item.position).toBe(true);

    const listed = await request(app)
      .get(`/api/v1/cards/${cardId}/checklist-items`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(listed.status).toBe(200);
    expect(listed.body.items.map((item: { content: string }) => item.content)).toEqual([
      "Second",
      "First",
    ]);

    const invalid = await request(app)
      .post(`/api/v1/cards/${cardId}/checklist-items`)
      .set(headers(tenant, tenant.actors.member))
      .send({ content: "" });

    expect(invalid.status).toBe(400);

    const viewerUpdate = await request(app)
      .patch(`/api/v1/checklist-items/${first.body.item.id}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ completed: false });

    expect(viewerUpdate.status).toBe(403);

    const detail = await request(app)
      .get(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(detail.body.card.checklistItems).toHaveLength(2);

    const removed = await request(app)
      .delete(`/api/v1/checklist-items/${first.body.item.id}`)
      .set(headers(tenant, tenant.actors.member));

    expect(removed.status).toBe(204);

    const foreignList = await request(app)
      .get(`/api/v1/cards/${cardId}/checklist-items`)
      .set(headers(foreign, foreign.actors.owner));

    expect(foreignList.status).toBe(404);
  });

  it("creates one-level subtasks and excludes them from the board snapshot", async () => {
    const tenant = await createTenant("subtask");
    const foreign = await createTenant("subtask-foreign");
    const fixture = await createBoardFixture(tenant, "Subtask", "SUB1");
    const cardId = await createCard(tenant, fixture.listId);

    const created = await request(app)
      .post(`/api/v1/cards/${cardId}/subtasks`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "Child task", assigneeId: tenant.actors.member.userId });

    expect(created.status).toBe(201);
    const subtaskId = created.body.subtask.id as string;
    expect(created.body.subtask.assignees).toEqual([
      expect.objectContaining({ userId: tenant.actors.member.userId }),
    ]);

    const nested = await request(app)
      .post(`/api/v1/cards/${subtaskId}/subtasks`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "Nested" });

    expect(nested.status).toBe(400);
    expect(nested.body.code).toBe("SUBTASK_DEPTH_EXCEEDED");

    const completed = await request(app)
      .patch(`/api/v1/subtasks/${subtaskId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ completed: true });

    expect(completed.status).toBe(200);
    expect(completed.body.subtask.completedAt).toEqual(expect.any(String));

    const detail = await request(app)
      .get(`/api/v1/cards/${cardId}`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(detail.body.card.subtasks).toHaveLength(1);
    expect(detail.body.card.subtasks[0]).toMatchObject({
      id: subtaskId,
      title: "Child task",
      completedAt: expect.any(String),
    });

    const boardCards = await request(app)
      .get(`/api/v1/lists/${fixture.listId}/cards`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(boardCards.body.cards.map((card: { id: string }) => card.id)).toEqual([cardId]);

    const snapshot = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/snapshot`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(snapshot.status).toBe(200);
    expect(snapshot.body.snapshot.cards.map((card: { id: string }) => card.id)).toEqual([cardId]);

    const moveSubtask = await request(app)
      .post(`/api/v1/cards/${subtaskId}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ listId: fixture.otherListId });

    expect(moveSubtask.status).toBe(400);
    expect(moveSubtask.body.code).toBe("SUBTASK_NOT_MOVEABLE");

    const removed = await request(app)
      .delete(`/api/v1/subtasks/${subtaskId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(removed.status).toBe(204);

    const afterDelete = await request(app)
      .get(`/api/v1/cards/${cardId}/subtasks`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(afterDelete.body.subtasks).toEqual([]);

    const foreignCreate = await request(app)
      .post(`/api/v1/cards/${cardId}/subtasks`)
      .set(headers(foreign, foreign.actors.owner))
      .send({ title: "Foreign" });

    expect(foreignCreate.status).toBe(404);
  });
});
