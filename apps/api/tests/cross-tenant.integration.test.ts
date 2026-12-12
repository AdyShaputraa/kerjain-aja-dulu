import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createFakeMailer } from "./fake-mailer";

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
  organizationName: string;
  actors: Record<Role, Actor>;
}

describe.skipIf(!hasDatabase)("cross-tenant and authorization matrix", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organizationName = `Isolation ${label} ${suffix}`;
    const organization = await prisma.organization.create({
      data: {
        name: organizationName,
        slug: `isolation-${label}-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });
    organizationIds.push(organization.id);

    const actors = {} as TenantFixture["actors"];

    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      const email = `${label}-${role}-${suffix}@${domain}`;
      const user = await prisma.user.create({
        data: {
          email,
          name: `${label} ${role}`,
          emailVerifiedAt: new Date(),
        },
      });

      await prisma.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role,
          status: "active",
        },
      });

      actors[role] = {
        userId: user.id,
        email,
        token: await accessTokens.sign(user.id),
      };
    }

    return { organizationId: organization.id, organizationName, actors };
  }

  function headers(tenant: TenantFixture, actor: Actor) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
  }

  async function membershipId(tenant: TenantFixture, actor: Actor): Promise<string> {
    const membership = await prisma.membership.findFirstOrThrow({
      where: {
        organizationId: tenant.organizationId,
        userId: actor.userId,
      },
      select: { id: true },
    });

    return membership.id;
  }

  function invite(tenant: TenantFixture, actor: Actor, email: string, role: Role) {
    return request(app)
      .post("/api/v1/organizations/current/invitations")
      .set(headers(tenant, actor))
      .send({ email, role });
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }, { createAccessTokenService }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
      import("../src/lib/access-token"),
    ]);

    prisma = client;
    app = createApp({ mailer: createFakeMailer().mailer, rateLimiters: false });
    accessTokens = createAccessTokenService({
      secret: process.env["JWT_ACCESS_SECRET"] ?? "test-access-secret-at-least-32-characters",
    });
    suffix = `${Date.now()}`;
    domain = `isolation-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("denies organization, member, and invitation access across tenants", async () => {
    const tenantA = await createTenant("cross-a");
    const tenantB = await createTenant("cross-b");
    const ownerA = headers(tenantA, tenantA.actors.owner);

    const readForeign = await request(app)
      .get("/api/v1/organizations/current")
      .set(headers(tenantB, tenantA.actors.owner));

    expect(readForeign.status).toBe(404);
    expect(readForeign.body).toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
    expect(JSON.stringify(readForeign.body)).not.toContain(tenantA.organizationId);

    const listForeign = await request(app)
      .get("/api/v1/organizations/current/members")
      .set(headers(tenantB, tenantA.actors.owner));

    expect(listForeign.status).toBe(404);

    const membershipB = await membershipId(tenantB, tenantB.actors.member);

    const updateForeign = await request(app)
      .patch(`/api/v1/organizations/current/members/${membershipB}`)
      .set(ownerA)
      .send({ role: "viewer" });

    expect(updateForeign.status).toBe(404);

    const deleteForeign = await request(app)
      .delete(`/api/v1/organizations/current/members/${membershipB}`)
      .set(ownerA);

    expect(deleteForeign.status).toBe(404);

    const created = await invite(
      tenantB,
      tenantB.actors.owner,
      `cross-${suffix}@${domain}`,
      "viewer",
    );
    expect(created.status).toBe(201);

    const invitationB = await prisma.invitation.findFirstOrThrow({
      where: { organizationId: tenantB.organizationId, email: `cross-${suffix}@${domain}` },
      select: { id: true },
    });
    const revokeForeign = await request(app)
      .delete(`/api/v1/organizations/current/invitations/${invitationB.id}`)
      .set(ownerA);

    expect(revokeForeign.status).toBe(404);
    await expect(
      prisma.membership.findFirstOrThrow({
        where: { id: membershipB },
        select: { role: true },
      }),
    ).resolves.toEqual({ role: "member" });
  });

  it("keeps project overrides tenant-scoped and demotion-only", async () => {
    const tenantA = await createTenant("project-a");
    const tenantB = await createTenant("project-b");
    const project = await prisma.project.create({
      data: { organizationId: tenantA.organizationId, name: "Isolation Project", key: "ISOA" },
    });
    const { createRbacService } = await import("../src/modules/rbac/rbac.service");
    const { projectRbacRepository } = await import("../src/modules/rbac/rbac.repository");
    const service = createRbacService({ repository: projectRbacRepository });
    const actor = (tenant: TenantFixture, role: Role) => ({
      userId: tenant.actors[role].userId,
      role,
      tenant: { organizationId: tenant.organizationId },
    });

    await expect(
      service.setProjectRole(
        actor(tenantA, "owner"),
        project.id,
        tenantA.actors.member.userId,
        "viewer",
      ),
    ).resolves.toMatchObject({ effectiveRole: "viewer" });

    await expect(
      service.getEffectiveRole(actor(tenantA, "admin"), project.id, tenantA.actors.member.userId),
    ).resolves.toEqual({ role: "viewer", source: "project_override" });

    await expect(
      service.getEffectiveRole(actor(tenantA, "owner"), project.id, tenantA.actors.admin.userId),
    ).resolves.toEqual({ role: "admin", source: "admin_bypass" });

    await expect(
      service.setProjectRole(
        actor(tenantA, "admin"),
        project.id,
        tenantA.actors.viewer.userId,
        "admin",
      ),
    ).rejects.toMatchObject({ status: 403, code: "PROJECT_ROLE_ESCALATION" });

    await expect(
      service.setProjectRole(
        actor(tenantB, "owner"),
        project.id,
        tenantB.actors.member.userId,
        "viewer",
      ),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      service.getEffectiveRole(actor(tenantA, "member"), project.id, tenantB.actors.member.userId),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("applies the organization, membership, and invitation role matrix", async () => {
    const tenant = await createTenant("matrix");

    for (const role of ["viewer", "member", "admin"] as const) {
      const denied = await request(app)
        .patch("/api/v1/organizations/current")
        .set(headers(tenant, tenant.actors[role]))
        .send({ name: "Renamed" });

      expect(denied.status, `${role} must not update the organization`).toBe(403);
    }

    const memberId = await membershipId(tenant, tenant.actors.member);

    for (const role of ["viewer", "member"] as const) {
      const denied = await request(app)
        .patch(`/api/v1/organizations/current/members/${memberId}`)
        .set(headers(tenant, tenant.actors[role]))
        .send({ role: "viewer" });

      expect(denied.status, `${role} must not update roles`).toBe(403);
    }

    const adminInvite = await invite(
      tenant,
      tenant.actors.admin,
      `admin-invite-${suffix}@${domain}`,
      "member",
    );

    expect(adminInvite.status).toBe(201);

    const adminEscalation = await invite(
      tenant,
      tenant.actors.admin,
      `admin-owner-${suffix}@${domain}`,
      "owner",
    );

    expect(adminEscalation.status).toBe(403);
    expect(adminEscalation.body).toMatchObject({ code: "ROLE_ASSIGNMENT_FORBIDDEN" });

    const memberInvite = await invite(
      tenant,
      tenant.actors.member,
      `member-invite-${suffix}@${domain}`,
      "viewer",
    );

    expect(memberInvite.status).toBe(403);

    const viewerList = await request(app)
      .get("/api/v1/organizations/current/invitations")
      .set(headers(tenant, tenant.actors.viewer));

    expect(viewerList.status).toBe(403);

    const adminList = await request(app)
      .get("/api/v1/organizations/current/invitations")
      .set(headers(tenant, tenant.actors.admin));

    expect(adminList.status).toBe(200);

    const ownerId = await membershipId(tenant, tenant.actors.owner);
    const lastOwner = await request(app)
      .delete(`/api/v1/organizations/current/members/${ownerId}`)
      .set(headers(tenant, tenant.actors.owner));

    expect(lastOwner.status).toBe(409);
    expect(lastOwner.body).toMatchObject({ code: "LAST_OWNER" });
  });

  it("returns generic errors without leaking tenant data", async () => {
    const tenantA = await createTenant("leak-a");
    const tenantB = await createTenant("leak-b");
    const foreign = await request(app)
      .get("/api/v1/organizations/current")
      .set(headers(tenantB, tenantA.actors.member));

    expect(foreign.status).toBe(404);
    expect(foreign.body).toMatchObject({
      title: "Not Found",
      detail: "The requested organization was not found.",
    });

    const serialized = JSON.stringify(foreign.body);

    expect(serialized).not.toContain(tenantA.organizationName);
    expect(serialized).not.toContain(tenantA.organizationId);
    expect(serialized).not.toContain(tenantA.actors.owner.email);
  });
});
