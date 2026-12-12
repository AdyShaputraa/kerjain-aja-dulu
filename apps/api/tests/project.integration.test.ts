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

describe.skipIf(!hasDatabase)("project CRUD integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Project ${label} ${suffix}`,
        slug: `project-${label}-${suffix}`,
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
    domain = `project-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("creates projects within the active tenant and hides foreign resources", async () => {
    const tenantA = await createTenant("create-a");
    const tenantB = await createTenant("create-b");

    const anonymous = await request(app)
      .post("/api/v1/projects")
      .send({ name: "Anon", key: "ANON" });

    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toMatchObject({ code: "UNAUTHENTICATED" });

    const viewer = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenantA, tenantA.actors.viewer))
      .send({ name: "Viewer project", key: "VIEW" });

    expect(viewer.status).toBe(403);

    const invalid = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenantA, tenantA.actors.member))
      .send({ name: "", key: "1" });

    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(invalid.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "name" }),
        expect.objectContaining({ path: "key" }),
      ]),
    );

    const created = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenantA, tenantA.actors.member))
      .send({ name: "  Website  ", key: " web ", description: " Public site " });

    expect(created.status).toBe(201);
    expect(created.body.project).toMatchObject({
      name: "Website",
      key: "WEB",
      description: "Public site",
      archivedAt: null,
      isFavorite: false,
      createdById: tenantA.actors.member.userId,
    });
    expect(created.body.project.id).toEqual(expect.any(String));

    const duplicate = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenantA, tenantA.actors.admin))
      .send({ name: "Duplicate", key: "WEB" });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ code: "PROJECT_KEY_TAKEN" });

    const otherTenant = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenantB, tenantB.actors.admin))
      .send({ name: "Other tenant", key: "WEB" });

    expect(otherTenant.status).toBe(201);

    const listA = await request(app)
      .get("/api/v1/projects")
      .set(headers(tenantA, tenantA.actors.viewer));

    expect(listA.status).toBe(200);
    expect(listA.body.projects).toHaveLength(1);
    expect(listA.body.projects[0]).toMatchObject({
      id: created.body.project.id,
      isFavorite: false,
    });

    const listB = await request(app)
      .get("/api/v1/projects")
      .set(headers(tenantB, tenantB.actors.admin));

    expect(listB.status).toBe(200);
    expect(listB.body.projects.map((project: { id: string }) => project.id)).not.toContain(
      created.body.project.id,
    );

    const foreign = await request(app)
      .get(`/api/v1/projects/${created.body.project.id}`)
      .set(headers(tenantB, tenantB.actors.owner));

    expect(foreign.status).toBe(404);

    const invalidId = await request(app)
      .get("/api/v1/projects/not-a-uuid")
      .set(headers(tenantA, tenantA.actors.member));

    expect(invalidId.status).toBe(400);
    expect(invalidId.body).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("updates, archives, favorites, and deletes with the role matrix", async () => {
    const tenant = await createTenant("lifecycle");
    const created = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Lifecycle", key: "LIFE" });
    const projectId = created.body.project.id as string;

    const viewerUpdate = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ name: "Viewer edit" });

    expect(viewerUpdate.status).toBe(403);

    const updated = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Lifecycle Baru", description: "" });

    expect(updated.status).toBe(200);
    expect(updated.body.project).toMatchObject({ name: "Lifecycle Baru", description: null });

    const viewerArchive = await request(app)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ archived: true });

    expect(viewerArchive.status).toBe(403);

    const archived = await request(app)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set(headers(tenant, tenant.actors.member))
      .send({});

    expect(archived.status).toBe(200);
    expect(archived.body.project.archivedAt).toEqual(expect.any(String));

    const activeList = await request(app)
      .get("/api/v1/projects")
      .set(headers(tenant, tenant.actors.viewer));

    expect(activeList.body.projects).toHaveLength(0);

    const archivedList = await request(app)
      .get("/api/v1/projects?archived=true")
      .set(headers(tenant, tenant.actors.viewer));

    expect(archivedList.body.projects).toHaveLength(1);

    const allList = await request(app)
      .get("/api/v1/projects?archived=all")
      .set(headers(tenant, tenant.actors.viewer));

    expect(allList.body.projects).toHaveLength(1);

    const invalidFilter = await request(app)
      .get("/api/v1/projects?archived=maybe")
      .set(headers(tenant, tenant.actors.viewer));

    expect(invalidFilter.status).toBe(400);

    const restored = await request(app)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set(headers(tenant, tenant.actors.member))
      .send({ archived: false });

    expect(restored.status).toBe(200);
    expect(restored.body.project.archivedAt).toBeNull();

    const favorited = await request(app)
      .post(`/api/v1/projects/${projectId}/favorite`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ favorite: true });

    expect(favorited.status).toBe(200);
    expect(favorited.body.project.isFavorite).toBe(true);

    const favoritesOnly = await request(app)
      .get("/api/v1/projects?favorite=true")
      .set(headers(tenant, tenant.actors.viewer));

    expect(favoritesOnly.body.projects).toHaveLength(1);

    const unfavorited = await request(app)
      .post(`/api/v1/projects/${projectId}/favorite`)
      .set(headers(tenant, tenant.actors.member))
      .send({ favorite: false });

    expect(unfavorited.status).toBe(200);
    expect(unfavorited.body.project.isFavorite).toBe(false);

    await expect(
      prisma.projectFavorite.count({
        where: { projectId, userId: tenant.actors.viewer.userId },
      }),
    ).resolves.toBe(1);

    const viewerUnfavorite = await request(app)
      .post(`/api/v1/projects/${projectId}/favorite`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ favorite: false });

    expect(viewerUnfavorite.status).toBe(200);
    expect(viewerUnfavorite.body.project.isFavorite).toBe(false);

    await expect(prisma.projectFavorite.count({ where: { projectId } })).resolves.toBe(0);

    const memberDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set(headers(tenant, tenant.actors.member));

    expect(memberDelete.status).toBe(403);

    const adminDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set(headers(tenant, tenant.actors.admin));

    expect(adminDelete.status).toBe(204);

    const missing = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set(headers(tenant, tenant.actors.admin));

    expect(missing.status).toBe(404);

    await expect(
      prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { deletedAt: true } }),
    ).resolves.toEqual({ deletedAt: expect.any(Date) });
  });

  it("rejects favorite changes for foreign projects", async () => {
    const tenantA = await createTenant("favorite-a");
    const tenantB = await createTenant("favorite-b");
    const created = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenantA, tenantA.actors.member))
      .send({ name: "Owned", key: "OWN" });

    const foreignFavorite = await request(app)
      .post(`/api/v1/projects/${created.body.project.id}/favorite`)
      .set(headers(tenantB, tenantB.actors.viewer))
      .send({ favorite: true });

    expect(foreignFavorite.status).toBe(404);
  });
});
