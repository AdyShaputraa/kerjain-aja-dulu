import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { rebalancedPosition } from "../src/lib/fractional-index";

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
}

describe.skipIf(!hasDatabase)("lists and cards core integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Lists ${label} ${suffix}`,
        slug: `lists-${label}-${suffix}`,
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

    return { projectId: project.id, boardId: board.id };
  }

  function headers(tenant: TenantFixture, actor: Actor) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
  }

  async function createList(
    tenant: TenantFixture,
    fixture: BoardFixture,
    name: string,
  ): Promise<{ id: string; position: string }> {
    const response = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name });

    expect(response.status).toBe(201);

    return response.body.list as { id: string; position: string };
  }

  async function createCard(
    tenant: TenantFixture,
    listId: string,
    title: string,
  ): Promise<{ id: string; position: string; listId: string }> {
    const response = await request(app)
      .post(`/api/v1/lists/${listId}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title });

    expect(response.status).toBe(201);

    return response.body.card as { id: string; position: string; listId: string };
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
    domain = `lists-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("implements list CRUD with fractional ordering and tenant isolation", async () => {
    const tenant = await createTenant("list");
    const foreignTenant = await createTenant("list-foreign");
    const fixture = await createBoardFixture(tenant, "List", "LST1");
    const foreignFixture = await createBoardFixture(foreignTenant, "Foreign", "LST1");
    const foreignList = await createList(foreignTenant, foreignFixture, "Foreign list");

    const anonymous = await request(app).get(`/api/v1/boards/${fixture.boardId}/lists`);

    expect(anonymous.status).toBe(401);

    const viewerCreate = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ name: "Viewer list" });

    expect(viewerCreate.status).toBe(403);

    const invalid = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "" });

    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({
      type: expect.any(String),
      title: "Validation Error",
      status: 400,
      errors: [expect.objectContaining({ path: "name" })],
    });

    const todo = await createList(tenant, fixture, "  Todo  ");
    const doing = await createList(tenant, fixture, "Doing");

    expect(todo.position < doing.position).toBe(true);

    const listed = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(listed.status).toBe(200);
    expect(listed.body.lists.map((list: { name: string }) => list.name)).toEqual(["Todo", "Doing"]);

    const viewerUpdate = await request(app)
      .patch(`/api/v1/lists/${todo.id}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ name: "Nope" });

    expect(viewerUpdate.status).toBe(403);

    const renamed = await request(app)
      .patch(`/api/v1/lists/${todo.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "To do" });

    expect(renamed.status).toBe(200);
    expect(renamed.body.list.name).toBe("To do");

    const moved = await request(app)
      .post(`/api/v1/lists/${doing.id}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ afterId: todo.id });

    expect(moved.status).toBe(200);
    expect(moved.body.list.position < todo.position).toBe(true);

    const reordered = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(tenant, tenant.actors.member));

    expect(reordered.body.lists.map((list: { name: string }) => list.name)).toEqual([
      "Doing",
      "To do",
    ]);

    const invalidMove = await request(app)
      .post(`/api/v1/lists/${todo.id}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ beforeId: foreignList.id });

    expect(invalidMove.status).toBe(400);
    expect(invalidMove.body.code).toBe("INVALID_MOVE_BOUNDS");

    const foreignView = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(foreignTenant, foreignTenant.actors.owner));

    expect(foreignView.status).toBe(404);

    const archived = await request(app)
      .delete(`/api/v1/lists/${todo.id}`)
      .set(headers(tenant, tenant.actors.member));

    expect(archived.status).toBe(204);

    const active = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/lists`)
      .set(headers(tenant, tenant.actors.member));

    expect(active.body.lists).toHaveLength(1);

    await expect(
      prisma.list.findUniqueOrThrow({ where: { id: todo.id }, select: { archivedAt: true } }),
    ).resolves.toEqual({ archivedAt: expect.any(Date) });

    const cardOnArchived = await request(app)
      .post(`/api/v1/lists/${todo.id}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "Nope" });

    expect(cardOnArchived.status).toBe(404);
  });

  it("implements card CRUD, normalization, and cross-list moves", async () => {
    const tenant = await createTenant("card");
    const foreignTenant = await createTenant("card-foreign");
    const fixture = await createBoardFixture(tenant, "Card", "CRD1");
    const foreignFixture = await createBoardFixture(foreignTenant, "Card foreign", "CRD1");
    const foreignList = await createList(foreignTenant, foreignFixture, "Foreign");

    const todo = await createList(tenant, fixture, "Todo");
    const doing = await createList(tenant, fixture, "Doing");

    const viewerCreate = await request(app)
      .post(`/api/v1/lists/${todo.id}/cards`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ title: "Viewer card" });

    expect(viewerCreate.status).toBe(403);

    const invalid = await request(app)
      .post(`/api/v1/lists/${todo.id}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "", dueDate: "not-a-date" });

    expect(invalid.status).toBe(400);
    expect(invalid.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "title" }),
        expect.objectContaining({ path: "dueDate" }),
      ]),
    );

    const first = await createCard(tenant, todo.id, "First card");
    const second = await createCard(tenant, todo.id, "Second card");
    const third = await createCard(tenant, doing.id, "Third card");

    expect(first.position < second.position).toBe(true);

    const listed = await request(app)
      .get(`/api/v1/lists/${todo.id}/cards`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(listed.status).toBe(200);
    expect(listed.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "First card",
      "Second card",
    ]);

    const moved = await request(app)
      .post(`/api/v1/cards/${first.id}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ listId: doing.id, afterId: third.id });

    expect(moved.status).toBe(200);
    expect(moved.body.card).toMatchObject({ listId: doing.id });
    expect(moved.body.card.position < third.position).toBe(true);

    const movedToEnd = await request(app)
      .post(`/api/v1/cards/${second.id}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ listId: doing.id });

    expect(movedToEnd.status).toBe(200);
    expect(movedToEnd.body.card.position > third.position).toBe(true);

    const crossBoard = await request(app)
      .post(`/api/v1/cards/${first.id}/move`)
      .set(headers(tenant, tenant.actors.member))
      .send({ listId: foreignList.id });

    expect(crossBoard.status).toBe(404);

    const updated = await request(app)
      .patch(`/api/v1/cards/${third.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title: "  Updated card  ", description: "  Details  ", dueDate: null });

    expect(updated.status).toBe(200);
    expect(updated.body.card).toMatchObject({
      title: "Updated card",
      description: "Details",
      dueDate: null,
    });

    const emptyDescription = await request(app)
      .patch(`/api/v1/cards/${third.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ description: "   " });

    expect(emptyDescription.body.card.description).toBeNull();

    const viewerUpdate = await request(app)
      .patch(`/api/v1/cards/${third.id}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ title: "Nope" });

    expect(viewerUpdate.status).toBe(403);

    const foreignUpdate = await request(app)
      .patch(`/api/v1/cards/${third.id}`)
      .set(headers(foreignTenant, foreignTenant.actors.owner))
      .send({ title: "Cross tenant" });

    expect(foreignUpdate.status).toBe(404);

    const deleted = await request(app)
      .delete(`/api/v1/cards/${third.id}`)
      .set(headers(tenant, tenant.actors.member));

    expect(deleted.status).toBe(204);

    const afterDelete = await request(app)
      .get(`/api/v1/lists/${doing.id}/cards`)
      .set(headers(tenant, tenant.actors.member));

    expect(afterDelete.body.cards.map((card: { id: string }) => card.id)).not.toContain(third.id);

    await expect(
      prisma.card.findUniqueOrThrow({ where: { id: third.id }, select: { deletedAt: true } }),
    ).resolves.toEqual({ deletedAt: expect.any(Date) });

    const anonymousDelete = await request(app).delete(`/api/v1/cards/${first.id}`);

    expect(anonymousDelete.status).toBe(401);
  });

  it("keeps positions unique when cards move concurrently", async () => {
    const tenant = await createTenant("concurrent");
    const fixture = await createBoardFixture(tenant, "Concurrent", "CRD2");
    const source = await createList(tenant, fixture, "Source");
    const target = await createList(tenant, fixture, "Target");
    const anchorA = await createCard(tenant, target.id, "Anchor A");
    const anchorB = await createCard(tenant, target.id, "Anchor B");
    const movingA = await createCard(tenant, source.id, "Moving A");
    const movingB = await createCard(tenant, source.id, "Moving B");

    const bounds = { listId: target.id, beforeId: anchorA.id, afterId: anchorB.id };
    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/v1/cards/${movingA.id}/move`)
        .set(headers(tenant, tenant.actors.member))
        .send(bounds),
      request(app)
        .post(`/api/v1/cards/${movingB.id}/move`)
        .set(headers(tenant, tenant.actors.member))
        .send(bounds),
    ]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const cards = await prisma.card.findMany({
      where: { listId: target.id, deletedAt: null },
      select: { id: true, position: true },
    });
    const positions = cards.map((card) => card.position);

    expect(new Set(positions).size).toBe(positions.length);
    expect(cards).toHaveLength(4);

    const ordered = await request(app)
      .get(`/api/v1/lists/${target.id}/cards`)
      .set(headers(tenant, tenant.actors.viewer));

    const orderedPositions = ordered.body.cards.map((card: { position: string }) => card.position);

    expect([...orderedPositions].sort()).toEqual(orderedPositions);
  });

  it("returns an optimized snapshot for 500 cards with ETag revalidation", async () => {
    const tenant = await createTenant("snapshot");
    const foreignTenant = await createTenant("snapshot-foreign");
    const fixture = await createBoardFixture(tenant, "Snapshot", "SNP1");
    const foreignFixture = await createBoardFixture(foreignTenant, "Snapshot foreign", "SNP1");

    for (let listIndex = 0; listIndex < 5; listIndex += 1) {
      const list = await prisma.list.create({
        data: {
          organizationId: tenant.organizationId,
          boardId: fixture.boardId,
          name: `List ${listIndex + 1}`,
          position: rebalancedPosition(listIndex),
        },
      });

      await prisma.card.createMany({
        data: Array.from({ length: 100 }, (_, cardIndex) => ({
          organizationId: tenant.organizationId,
          boardId: fixture.boardId,
          listId: list.id,
          title: `Card ${listIndex + 1}-${cardIndex + 1}`,
          position: rebalancedPosition(cardIndex),
          createdById: tenant.actors.member.userId,
        })),
      });
    }

    const archivedList = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: fixture.boardId,
        name: "Archived",
        position: rebalancedPosition(10),
        archivedAt: new Date(),
      },
    });
    await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: fixture.boardId,
        listId: archivedList.id,
        title: "Archived card",
        position: "i",
      },
    });
    const deletedCard = await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: fixture.boardId,
        listId: (
          await prisma.list.findFirstOrThrow({
            where: { boardId: fixture.boardId, archivedAt: null },
          })
        ).id,
        title: "Deleted card",
        position: "zzzzzzzzzzzz",
        deletedAt: new Date(),
      },
    });

    const startedAt = performance.now();
    const snapshot = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/snapshot`)
      .set(headers(tenant, tenant.actors.viewer));
    const duration = performance.now() - startedAt;

    expect(snapshot.status).toBe(200);
    expect(duration).toBeLessThan(2000);
    expect(snapshot.body.snapshot).toMatchObject({
      board: { id: fixture.boardId },
      version: expect.any(String),
    });
    expect(snapshot.body.snapshot.lists).toHaveLength(5);
    expect(snapshot.body.snapshot.cards).toHaveLength(500);
    expect(snapshot.headers["etag"]).toEqual(expect.any(String));
    expect(snapshot.body.snapshot.cards.map((card: { id: string }) => card.id)).not.toContain(
      deletedCard.id,
    );
    expect(snapshot.body.snapshot.cards[0]).toMatchObject({
      id: expect.any(String),
      boardId: fixture.boardId,
      listId: expect.any(String),
      title: expect.any(String),
      position: expect.any(String),
      dueDate: null,
    });

    const cardsByList = new Map<string, string[]>();

    for (const card of snapshot.body.snapshot.cards as Array<{
      listId: string;
      position: string;
    }>) {
      const positions = cardsByList.get(card.listId) ?? [];
      positions.push(card.position);
      cardsByList.set(card.listId, positions);
    }

    for (const positions of cardsByList.values()) {
      expect([...positions].sort()).toEqual(positions);
    }

    const notModified = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/snapshot`)
      .set(headers(tenant, tenant.actors.viewer))
      .set("If-None-Match", snapshot.headers["etag"] as string);

    expect(notModified.status).toBe(304);
    expect(notModified.text).toBe("");

    const anonymous = await request(app).get(`/api/v1/boards/${fixture.boardId}/snapshot`);

    expect(anonymous.status).toBe(401);

    const foreign = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/snapshot`)
      .set(headers(foreignTenant, foreignTenant.actors.owner));

    expect(foreign.status).toBe(404);

    expect(foreignFixture.boardId).not.toBe(fixture.boardId);
  });
});
