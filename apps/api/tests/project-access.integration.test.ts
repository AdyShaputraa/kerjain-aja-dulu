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

describe.skipIf(!hasDatabase)("project access and authorization integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Access ${label} ${suffix}`,
        slug: `access-${label}-${suffix}`,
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

  async function createProject(tenant: TenantFixture, key: string) {
    const response = await request(app)
      .post("/api/v1/projects")
      .set(headers(tenant, tenant.actors.member))
      .send({ name: `Project ${key}`, key });

    expect(response.status).toBe(201);

    return response.body.project as { id: string };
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
    domain = `access-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("applies project overrides to project and board endpoints", async () => {
    const tenant = await createTenant("override");
    const project = await createProject(tenant, "OVR1");
    const board = await request(app)
      .post(`/api/v1/projects/${project.id}/boards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Override board" });

    expect(board.status).toBe(201);

    const setOverride = await request(app)
      .put(`/api/v1/projects/${project.id}/access/${tenant.actors.member.userId}`)
      .set(headers(tenant, tenant.actors.owner))
      .send({ role: "viewer" });

    expect(setOverride.status).toBe(200);
    expect(setOverride.body.member).toMatchObject({
      userId: tenant.actors.member.userId,
      organizationRole: "member",
      overrideRole: "viewer",
      effectiveRole: "viewer",
      source: "project_override",
    });

    const projectUpdate = await request(app)
      .patch(`/api/v1/projects/${project.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Denied" });

    expect(projectUpdate.status).toBe(403);

    const projectArchive = await request(app)
      .post(`/api/v1/projects/${project.id}/archive`)
      .set(headers(tenant, tenant.actors.member))
      .send({ archived: true });

    expect(projectArchive.status).toBe(403);

    const projectRead = await request(app)
      .get(`/api/v1/projects/${project.id}`)
      .set(headers(tenant, tenant.actors.member));

    expect(projectRead.status).toBe(200);

    const projectFavorite = await request(app)
      .post(`/api/v1/projects/${project.id}/favorite`)
      .set(headers(tenant, tenant.actors.member))
      .send({ favorite: true });

    expect(projectFavorite.status).toBe(200);

    const boardCreate = await request(app)
      .post(`/api/v1/projects/${project.id}/boards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Denied board" });

    expect(boardCreate.status).toBe(403);

    const boardUpdate = await request(app)
      .patch(`/api/v1/boards/${board.body.board.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Denied" });

    expect(boardUpdate.status).toBe(403);

    const boardRead = await request(app)
      .get(`/api/v1/boards/${board.body.board.id}`)
      .set(headers(tenant, tenant.actors.member));

    expect(boardRead.status).toBe(200);

    const ownerUpdate = await request(app)
      .patch(`/api/v1/projects/${project.id}`)
      .set(headers(tenant, tenant.actors.owner))
      .send({ name: "Owner update" });

    expect(ownerUpdate.status).toBe(200);

    const removeOverride = await request(app)
      .delete(`/api/v1/projects/${project.id}/access/${tenant.actors.member.userId}`)
      .set(headers(tenant, tenant.actors.owner));

    expect(removeOverride.status).toBe(204);

    const memberUpdate = await request(app)
      .patch(`/api/v1/projects/${project.id}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Member update again" });

    expect(memberUpdate.status).toBe(200);
  });

  it("enforces the project access management matrix", async () => {
    const tenant = await createTenant("matrix");
    const tenantB = await createTenant("matrix-b");
    const project = await createProject(tenant, "OVR2");

    const viewerList = await request(app)
      .get(`/api/v1/projects/${project.id}/access`)
      .set(headers(tenant, tenant.actors.viewer));

    expect(viewerList.status).toBe(200);
    expect(viewerList.body.members).toHaveLength(4);
    expect(
      viewerList.body.members.find(
        (member: { userId: string }) => member.userId === tenant.actors.owner.userId,
      ),
    ).toMatchObject({ organizationRole: "owner", effectiveRole: "owner", source: "admin_bypass" });

    for (const role of ["member", "viewer"] as const) {
      const denied = await request(app)
        .put(`/api/v1/projects/${project.id}/access/${tenant.actors.member.userId}`)
        .set(headers(tenant, tenant.actors[role]))
        .send({ role: "viewer" });

      expect(denied.status, role).toBe(403);
    }

    const escalation = await request(app)
      .put(`/api/v1/projects/${project.id}/access/${tenant.actors.viewer.userId}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ role: "member" });

    expect(escalation.status).toBe(403);
    expect(escalation.body).toMatchObject({ code: "PROJECT_ROLE_ESCALATION" });

    const adminOverride = await request(app)
      .put(`/api/v1/projects/${project.id}/access/${tenant.actors.admin.userId}`)
      .set(headers(tenant, tenant.actors.owner))
      .send({ role: "viewer" });

    expect(adminOverride.status).toBe(400);
    expect(adminOverride.body).toMatchObject({ code: "PROJECT_OVERRIDE_NOT_APPLICABLE" });

    const ownerOverride = await request(app)
      .put(`/api/v1/projects/${project.id}/access/${tenant.actors.owner.userId}`)
      .set(headers(tenant, tenant.actors.owner))
      .send({ role: "viewer" });

    expect(ownerOverride.status).toBe(400);

    const invalidRole = await request(app)
      .put(`/api/v1/projects/${project.id}/access/${tenant.actors.member.userId}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ role: "owner" });

    expect(invalidRole.status).toBe(403);
    expect(invalidRole.body).toMatchObject({ code: "PROJECT_ROLE_ESCALATION" });

    const missingUser = await request(app)
      .put(`/api/v1/projects/${project.id}/access/8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ role: "viewer" });

    expect(missingUser.status).toBe(404);

    const foreignProject = await request(app)
      .get(`/api/v1/projects/${project.id}/access`)
      .set(headers(tenantB, tenantB.actors.owner));

    expect(foreignProject.status).toBe(404);

    const foreignSet = await request(app)
      .put(`/api/v1/projects/${project.id}/access/${tenantB.actors.member.userId}`)
      .set(headers(tenantB, tenantB.actors.owner))
      .send({ role: "viewer" });

    expect(foreignSet.status).toBe(404);
  });

  it("keeps the primary write when a domain event handler fails", async () => {
    const tenant = await createTenant("event");
    const { domainEvents } = await import("../src/lib/domain-events");
    const unsubscribe = domainEvents.subscribe("project.created", () => {
      throw new Error("notification down");
    });

    try {
      const response = await request(app)
        .post("/api/v1/projects")
        .set(headers(tenant, tenant.actors.member))
        .send({ name: "Event project", key: "EVNT" });

      expect(response.status).toBe(201);

      await expect(
        prisma.project.count({
          where: {
            id: response.body.project.id,
            organizationId: tenant.organizationId,
          },
        }),
      ).resolves.toBe(1);
    } finally {
      unsubscribe();
    }
  });
});
