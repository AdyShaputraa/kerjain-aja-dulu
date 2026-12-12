import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createFakeMailer, extractToken } from "./fake-mailer";

import type { AccessTokenService } from "../src/lib/access-token";
import type { FakeMailer } from "./fake-mailer";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const password = "correct horse battery staple";

interface Actor {
  userId: string;
  email: string;
  token: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<"owner" | "admin" | "member" | "viewer", Actor>;
}

describe.skipIf(!hasDatabase)("organization, invitation, and RBAC integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let mailer: FakeMailer;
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

  function invite(
    tenant: TenantFixture,
    actor: Actor,
    email: string,
    role: "owner" | "admin" | "member" | "viewer" = "member",
  ) {
    return request(app)
      .post("/api/v1/organizations/current/invitations")
      .set(headers(tenant, actor))
      .send({ email, role });
  }

  function invitationTokenFor(email: string): string {
    const message = mailer.messages.filter((candidate) => candidate.to === email).at(-1);

    return extractToken(message);
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }, { createAccessTokenService }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
      import("../src/lib/access-token"),
    ]);

    prisma = client;
    mailer = createFakeMailer();
    app = createApp({ mailer: mailer.mailer, rateLimiters: false });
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
    await prisma.user.deleteMany({ where: { email: { endsWith: `.${domain}` } } });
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

  it("creates, reads, accepts, and invalidates an invitation once", async () => {
    const tenant = await createTenant("invite-flow");
    const inviteeEmail = `invitee-${suffix}@${domain}`;

    const created = await invite(tenant, tenant.actors.owner, inviteeEmail, "member");

    expect(created.status).toBe(201);
    expect(created.body.invitation).toMatchObject({ email: inviteeEmail, role: "member" });
    expect(created.body.invitation).not.toHaveProperty("tokenHash");

    const token = invitationTokenFor(inviteeEmail);
    const details = await request(app).get(`/api/v1/invitations/${token}`);

    expect(details.status).toBe(200);
    expect(details.body).toMatchObject({
      email: inviteeEmail,
      organizationName: `RBAC invite-flow ${suffix}`,
      hasAccount: false,
      status: "pending",
    });

    const accepted = await request(app)
      .post(`/api/v1/invitations/${token}/accept`)
      .send({ name: "Invitee", password });

    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({
      status: "accepted",
      email: inviteeEmail,
      role: "member",
    });

    const membership = await prisma.membership.findFirstOrThrow({
      where: { organizationId: tenant.organizationId, user: { email: inviteeEmail } },
    });

    expect(membership.status).toBe("active");

    const replay = await request(app)
      .post(`/api/v1/invitations/${token}/accept`)
      .send({ password });

    expect(replay.status).toBe(410);
    expect(replay.body).toMatchObject({ code: "INVITATION_ALREADY_ACCEPTED" });
  });

  it("requires sign-in for existing accounts and prevents role escalation", async () => {
    const tenant = await createTenant("invite-existing");
    const existingEmail = `existing-${suffix}@${domain}`;
    const existingUser = await prisma.user.create({
      data: { email: existingEmail, emailVerifiedAt: new Date() },
    });
    const existingToken = await accessTokens.sign(existingUser.id);

    const created = await invite(tenant, tenant.actors.owner, existingEmail, "viewer");
    expect(created.status).toBe(201);
    const token = invitationTokenFor(existingEmail);

    const noSession = await request(app).post(`/api/v1/invitations/${token}/accept`).send({});

    expect(noSession.status).toBe(401);
    expect(noSession.body).toMatchObject({ code: "SIGN_IN_REQUIRED" });

    const accepted = await request(app)
      .post(`/api/v1/invitations/${token}/accept`)
      .set({ Authorization: `Bearer ${existingToken}` })
      .send({});

    expect(accepted.status).toBe(200);
    await expect(
      prisma.membership.count({
        where: { organizationId: tenant.organizationId, userId: existingUser.id },
      }),
    ).resolves.toBe(1);

    const escalation = await invite(
      tenant,
      tenant.actors.admin,
      `escalate-${suffix}@${domain}`,
      "owner",
    );

    expect(escalation.status).toBe(403);
    expect(escalation.body).toMatchObject({ code: "ROLE_ASSIGNMENT_FORBIDDEN" });
  });

  it("rejects duplicate members, duplicate invitations, and revoked or expired tokens", async () => {
    const tenant = await createTenant("invite-edges");

    const duplicateMember = await invite(
      tenant,
      tenant.actors.owner,
      tenant.actors.member.email,
      "member",
    );

    expect(duplicateMember.status).toBe(409);
    expect(duplicateMember.body).toMatchObject({ code: "ALREADY_MEMBER" });

    const email = `edge-${suffix}@${domain}`;
    expect((await invite(tenant, tenant.actors.owner, email)).status).toBe(201);

    const duplicate = await invite(tenant, tenant.actors.owner, email);

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ code: "INVITATION_PENDING" });

    const token = invitationTokenFor(email);
    const invitation = await prisma.invitation.findFirstOrThrow({
      where: { organizationId: tenant.organizationId, email },
    });
    const revoked = await request(app)
      .delete(`/api/v1/organizations/current/invitations/${invitation.id}`)
      .set(headers(tenant, tenant.actors.admin));

    expect(revoked.status).toBe(204);

    const revokedAccept = await request(app)
      .post(`/api/v1/invitations/${token}/accept`)
      .send({ password });

    expect(revokedAccept.status).toBe(410);
    expect(revokedAccept.body).toMatchObject({ code: "INVITATION_REVOKED" });

    const expiredEmail = `expired-${suffix}@${domain}`;
    expect((await invite(tenant, tenant.actors.owner, expiredEmail)).status).toBe(201);
    const expiredToken = invitationTokenFor(expiredEmail);

    await prisma.invitation.updateMany({
      where: { organizationId: tenant.organizationId, email: expiredEmail },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const expired = await request(app)
      .post(`/api/v1/invitations/${expiredToken}/accept`)
      .send({ password });

    expect(expired.status).toBe(410);
    expect(expired.body).toMatchObject({ code: "INVITATION_EXPIRED" });
  });

  it("hides cross-tenant members and invitations", async () => {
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

    const email = `cross-${suffix}@${domain}`;
    expect((await invite(tenantB, tenantB.actors.owner, email)).status).toBe(201);
    const invitationB = await prisma.invitation.findFirstOrThrow({
      where: { organizationId: tenantB.organizationId, email },
    });

    const revokeForeign = await request(app)
      .delete(`/api/v1/organizations/current/invitations/${invitationB.id}`)
      .set(headers(tenantA, tenantA.actors.owner));

    expect(revokeForeign.status).toBe(404);
  });

  it("resolves project role overrides and rejects cross-tenant access", async () => {
    const tenantA = await createTenant("project-a");
    const tenantB = await createTenant("project-b");
    const project = await prisma.project.create({
      data: { organizationId: tenantA.organizationId, name: "Project A" },
    });
    const { createRbacService } = await import("../src/modules/rbac/rbac.service");
    const { projectRbacRepository } = await import("../src/modules/rbac/rbac.repository");
    const service = createRbacService({ repository: projectRbacRepository });
    const actor = (tenant: TenantFixture, role: "owner" | "admin" | "member") => ({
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
    ).resolves.toMatchObject({ role: "viewer", effectiveRole: "viewer" });

    await expect(
      service.getEffectiveRole(actor(tenantA, "admin"), project.id, tenantA.actors.member.userId),
    ).resolves.toEqual({ role: "viewer", source: "project_override" });

    await expect(
      service.setProjectRole(
        actor(tenantA, "admin"),
        project.id,
        tenantA.actors.viewer.userId,
        "admin",
      ),
    ).rejects.toMatchObject({ code: "PROJECT_ROLE_ESCALATION" });

    await expect(
      service.setProjectRole(
        actor(tenantB, "owner"),
        project.id,
        tenantB.actors.member.userId,
        "viewer",
      ),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      service.getEffectiveRole(actor(tenantA, "owner"), project.id, tenantB.actors.member.userId),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("restricts invitation listing and membership changes to managers", async () => {
    const tenant = await createTenant("matrix-invites");

    const memberList = await request(app)
      .get("/api/v1/organizations/current/invitations")
      .set(headers(tenant, tenant.actors.member));

    expect(memberList.status).toBe(403);

    const viewerInvite = await invite(
      tenant,
      tenant.actors.viewer,
      `viewer-invite-${suffix}@${domain}`,
    );

    expect(viewerInvite.status).toBe(403);

    const ownerList = await request(app)
      .get("/api/v1/organizations/current/invitations")
      .set(headers(tenant, tenant.actors.owner));

    expect(ownerList.status).toBe(200);
  });
});
