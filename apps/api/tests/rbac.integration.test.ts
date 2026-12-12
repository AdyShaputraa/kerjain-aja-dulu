import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

interface Actor {
  userId: string;
  email: string;
  token: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<"owner" | "admin" | "member" | "viewer", Actor>;
}

describe.skipIf(!hasDatabase)("organization and membership authorization integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let suffix: string;
  let domain: string;
  let accessTokens: AccessTokenService;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `RBAC ${label} ${suffix}`,
        slug: `rbac-${label}-${suffix}`,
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
    domain = `rbac-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("returns 401 without a token and 404 for a foreign organization header", async () => {
    const tenantA = await createTenant("iso-a");
    const tenantB = await createTenant("iso-b");

    const anonymous = await request(app).get("/api/v1/organizations/current");

    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toMatchObject({ code: "UNAUTHENTICATED" });

    const foreign = await request(app)
      .get("/api/v1/organizations/current")
      .set(headers(tenantB, tenantA.actors.owner));

    expect(foreign.status).toBe(404);
    expect(foreign.body).toMatchObject({ code: "ORGANIZATION_NOT_FOUND" });
  });

  it("enforces the organization settings matrix", async () => {
    const tenant = await createTenant("matrix-org");

    for (const role of ["viewer", "member", "admin"] as const) {
      const response = await request(app)
        .patch("/api/v1/organizations/current")
        .set(headers(tenant, tenant.actors[role]))
        .send({ name: "Renamed" });

      expect(response.status, role).toBe(403);
    }

    const owner = await request(app)
      .patch("/api/v1/organizations/current")
      .set(headers(tenant, tenant.actors.owner))
      .send({
        name: "RBAC Renamed",
        allowedEmailDomains: ["Example.com", "example.com", "internal.test"],
        defaultRole: "viewer",
      });

    expect(owner.status).toBe(200);
    expect(owner.body.organization).toMatchObject({
      name: "RBAC Renamed",
      allowedEmailDomains: ["example.com", "internal.test"],
      defaultRole: "viewer",
    });

    const viewerRead = await request(app)
      .get("/api/v1/organizations/current")
      .set(headers(tenant, tenant.actors.viewer));

    expect(viewerRead.status).toBe(200);
  });

  it("enforces the member management matrix and last-owner guard", async () => {
    const tenant = await createTenant("matrix-members");
    const members = await request(app)
      .get("/api/v1/organizations/current/members")
      .set(headers(tenant, tenant.actors.viewer));

    expect(members.status).toBe(200);
    expect(members.body.members).toHaveLength(4);

    const target = members.body.members.find(
      (member: { userId: string }) => member.userId === tenant.actors.member.userId,
    );

    const viewerDenied = await request(app)
      .patch(`/api/v1/organizations/current/members/${target.id}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ role: "viewer" });

    expect(viewerDenied.status).toBe(403);

    const escalated = await request(app)
      .patch(`/api/v1/organizations/current/members/${target.id}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ role: "admin" });

    expect(escalated.status).toBe(403);

    const adminChanged = await request(app)
      .patch(`/api/v1/organizations/current/members/${target.id}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ role: "viewer" });

    expect(adminChanged.status).toBe(200);
    expect(adminChanged.body.member.role).toBe("viewer");

    const ownerMembership = await prisma.membership.findFirstOrThrow({
      where: {
        organizationId: tenant.organizationId,
        userId: tenant.actors.owner.userId,
      },
    });

    const lastOwner = await request(app)
      .patch(`/api/v1/organizations/current/members/${ownerMembership.id}`)
      .set(headers(tenant, tenant.actors.owner))
      .send({ role: "admin" });

    expect(lastOwner.status).toBe(409);
    expect(lastOwner.body).toMatchObject({ code: "LAST_OWNER" });
  });

  it("hides cross-tenant memberships", async () => {
    const tenantA = await createTenant("cross-a");
    const tenantB = await createTenant("cross-b");
    const membersB = await request(app)
      .get("/api/v1/organizations/current/members")
      .set(headers(tenantB, tenantB.actors.owner));
    const membershipB = membersB.body.members.find(
      (member: { userId: string }) => member.userId === tenantB.actors.member.userId,
    );

    const updateForeign = await request(app)
      .patch(`/api/v1/organizations/current/members/${membershipB.id}`)
      .set(headers(tenantA, tenantA.actors.owner))
      .send({ role: "viewer" });

    expect(updateForeign.status).toBe(404);

    const deleteForeign = await request(app)
      .delete(`/api/v1/organizations/current/members/${membershipB.id}`)
      .set(headers(tenantA, tenantA.actors.owner));

    expect(deleteForeign.status).toBe(404);
  });
});
