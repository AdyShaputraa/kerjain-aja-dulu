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

describe.skipIf(!hasDatabase)("board CRUD integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Board ${label} ${suffix}`,
        slug: `board-${label}-${suffix}`,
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

  async function createProject(tenant: TenantFixture, label: string, key: string) {
    return prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: `Project ${label}`,
        key,
        createdById: tenant.actors.owner.userId,
      },
    });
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
    domain = `board-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("creates boards inside a tenant project and hides foreign resources", async () => {
    const tenantA = await createTenant("create-a");
    const tenantB = await createTenant("create-b");
    const projectA = await createProject(tenantA, "A", "BRD1");
    const projectB = await createProject(tenantB, "B", "BRD1");

    const anonymous = await request(app)
      .get(`/api/v1/projects/${projectA.id}/boards`)
      .set("X-Organization-Id", tenantA.organizationId);

    expect(anonymous.status).toBe(401);

    const viewer = await request(app)
      .post(`/api/v1/projects/${projectA.id}/boards`)
      .set(headers(tenantA, tenantA.actors.viewer))
      .send({ name: "Viewer board" });

    expect(viewer.status).toBe(403);

    const invalid = await request(app)
      .post(`/api/v1/projects/${projectA.id}/boards`)
      .set(headers(tenantA, tenantA.actors.member))
      .send({ name: "", backgroundPreset: "neon" });

    expect(invalid.status).toBe(400);
    expect(invalid.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "name" }),
        expect.objectContaining({ path: "backgroundPreset" }),
      ]),
    );

    const created = await request(app)
      .post(`/api/v1/projects/${projectA.id}/boards`)
      .set(headers(tenantA, tenantA.actors.member))
      .send({ name: "  Roadmap  ", description: " Quarterly ", backgroundPreset: "sunset" });

    expect(created.status).toBe(201);
    expect(created.body.board).toMatchObject({
      projectId: projectA.id,
      name: "Roadmap",
      description: "Quarterly",
      backgroundPreset: "sunset",
      archivedAt: null,
      isFavorite: false,
      createdById: tenantA.actors.member.userId,
    });

    const listA = await request(app)
      .get(`/api/v1/projects/${projectA.id}/boards`)
      .set(headers(tenantA, tenantA.actors.viewer));

    expect(listA.status).toBe(200);
    expect(listA.body.boards).toHaveLength(1);
    expect(listA.body.boards[0]).toMatchObject({ id: created.body.board.id, isFavorite: false });

    const listB = await request(app)
      .get(`/api/v1/projects/${projectB.id}/boards`)
      .set(headers(tenantB, tenantB.actors.owner));

    expect(listB.body.boards).toHaveLength(0);

    const foreignProject = await request(app)
      .get(`/api/v1/projects/${projectA.id}/boards`)
      .set(headers(tenantB, tenantB.actors.owner));

    expect(foreignProject.status).toBe(404);

    const foreignBoard = await request(app)
      .get(`/api/v1/boards/${created.body.board.id}`)
      .set(headers(tenantB, tenantB.actors.owner));

    expect(foreignBoard.status).toBe(404);

    const invalidId = await request(app)
      .get("/api/v1/boards/not-a-uuid")
      .set(headers(tenantA, tenantA.actors.member));

    expect(invalidId.status).toBe(400);
  });

  it("updates, archives, favorites, and deletes boards with the role matrix", async () => {
    const tenant = await createTenant("lifecycle");
    const project = await createProject(tenant, "Lifecycle", "BRD2");
    const created = await request(app)
      .post(`/api/v1/projects/${project.id}/boards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Lifecycle", backgroundPreset: "forest" });
    const boardId = created.body.board.id as string;

    const viewerUpdate = await request(app)
      .patch(`/api/v1/boards/${boardId}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ name: "Viewer edit" });

    expect(viewerUpdate.status).toBe(403);

    const updated = await request(app)
      .patch(`/api/v1/boards/${boardId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ description: "", backgroundPreset: "plum" });

    expect(updated.status).toBe(200);
    expect(updated.body.board).toMatchObject({
      description: null,
      backgroundPreset: "plum",
    });

    const viewerArchive = await request(app)
      .post(`/api/v1/boards/${boardId}/archive`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({});

    expect(viewerArchive.status).toBe(403);

    const archived = await request(app)
      .post(`/api/v1/boards/${boardId}/archive`)
      .set(headers(tenant, tenant.actors.member))
      .send({});

    expect(archived.status).toBe(200);
    expect(archived.body.board.archivedAt).toEqual(expect.any(String));

    const activeList = await request(app)
      .get(`/api/v1/projects/${project.id}/boards`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(activeList.body.boards).toHaveLength(0);

    const archivedList = await request(app)
      .get(`/api/v1/projects/${project.id}/boards?archived=true`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(archivedList.body.boards).toHaveLength(1);

    const restored = await request(app)
      .post(`/api/v1/boards/${boardId}/archive`)
      .set(headers(tenant, tenant.actors.member))
      .send({ archived: false });

    expect(restored.status).toBe(200);
    expect(restored.body.board.archivedAt).toBeNull();

    const favorited = await request(app)
      .post(`/api/v1/boards/${boardId}/favorite`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ favorite: true });

    expect(favorited.status).toBe(200);
    expect(favorited.body.board.isFavorite).toBe(true);

    const favoritesOnly = await request(app)
      .get(`/api/v1/projects/${project.id}/boards?favorite=true`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(favoritesOnly.body.boards).toHaveLength(1);

    const memberView = await request(app)
      .get(`/api/v1/boards/${boardId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(memberView.body.board.isFavorite).toBe(false);

    const viewerDelete = await request(app)
      .delete(`/api/v1/boards/${boardId}`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(viewerDelete.status).toBe(403);

    const memberDelete = await request(app)
      .delete(`/api/v1/boards/${boardId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(memberDelete.status).toBe(204);

    const missing = await request(app)
      .get(`/api/v1/boards/${boardId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(missing.status).toBe(404);

    await expect(
      prisma.board.findUniqueOrThrow({ where: { id: boardId }, select: { deletedAt: true } }),
    ).resolves.toEqual({ deletedAt: expect.any(Date) });
  });

  it("rejects favorite changes for foreign boards", async () => {
    const tenantA = await createTenant("favorite-a");
    const tenantB = await createTenant("favorite-b");
    const project = await createProject(tenantA, "Favorite", "BRD3");
    const created = await request(app)
      .post(`/api/v1/projects/${project.id}/boards`)
      .set(headers(tenantA, tenantA.actors.member))
      .send({ name: "Owned" });

    const foreignFavorite = await request(app)
      .post(`/api/v1/boards/${created.body.board.id}/favorite`)
      .set(headers(tenantB, tenantB.actors.viewer))
      .send({ favorite: true });

    expect(foreignFavorite.status).toBe(404);
  });
});
