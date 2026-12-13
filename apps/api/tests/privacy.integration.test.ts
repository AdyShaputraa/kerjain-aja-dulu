import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hashPassword } from "../src/modules/auth/password.service";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const PASSWORD = "correct horse battery staple";

describe.skipIf(!hasDatabase)("privacy integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  let organizationId: string;
  let ownerToken: string;
  let memberToken: string;
  let memberEmail: string;
  let memberId: string;
  let ownerId: string;
  let foreignToken: string;
  let foreignOrganizationId: string;
  const organizationIds: string[] = [];

  function headers(token: string, org = organizationId) {
    return { Authorization: `Bearer ${token}`, "X-Organization-Id": org };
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
    domain = `privacy-${suffix}.test`;
    const passwordHash = await hashPassword(PASSWORD);
    const organization = await prisma.organization.create({
      data: {
        name: `Privacy ${suffix}`,
        slug: `privacy-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });

    organizationId = organization.id;
    organizationIds.push(organization.id);

    const owner = await prisma.user.create({
      data: {
        email: `privacy-owner-${suffix}@${domain}`,
        name: "Owner",
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });
    const member = await prisma.user.create({
      data: {
        email: `privacy-member-${suffix}@${domain}`,
        name: "Member",
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });

    ownerId = owner.id;
    memberId = member.id;
    memberEmail = member.email;
    await prisma.membership.createMany({
      data: [
        { organizationId, userId: owner.id, role: "owner", status: "active" },
        { organizationId, userId: member.id, role: "member", status: "active" },
      ],
    });
    ownerToken = await accessTokens.sign(owner.id);
    memberToken = await accessTokens.sign(member.id);

    const foreignOrganization = await prisma.organization.create({
      data: {
        name: `Privacy foreign ${suffix}`,
        slug: `privacy-foreign-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });
    foreignOrganizationId = foreignOrganization.id;
    organizationIds.push(foreignOrganization.id);
    const foreignUser = await prisma.user.create({
      data: {
        email: `privacy-foreign-${suffix}@${domain}`,
        name: "Foreign",
        emailVerifiedAt: new Date(),
      },
    });

    await prisma.membership.create({
      data: {
        organizationId: foreignOrganization.id,
        userId: foreignUser.id,
        role: "owner",
        status: "active",
      },
    });
    foreignToken = await accessTokens.sign(foreignUser.id);
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("enforces retention permissions and validation", async () => {
    const memberRead = await request(app)
      .get("/api/v1/organizations/current/retention")
      .set(headers(memberToken));
    expect(memberRead.status).toBe(403);

    const adminRead = await request(app)
      .get("/api/v1/organizations/current/retention")
      .set(headers(ownerToken));
    expect(adminRead.status).toBe(200);
    expect(adminRead.body.retention).toMatchObject({
      activityDays: 365,
      notificationDays: 180,
      exportHours: 24,
    });

    const memberUpdate = await request(app)
      .patch("/api/v1/organizations/current/retention")
      .set(headers(memberToken))
      .send({ activityDays: 30 });
    expect(memberUpdate.status).toBe(403);

    const invalid = await request(app)
      .patch("/api/v1/organizations/current/retention")
      .set(headers(ownerToken))
      .send({ activityDays: 1 });
    expect(invalid.status).toBe(400);

    const updated = await request(app)
      .patch("/api/v1/organizations/current/retention")
      .set(headers(ownerToken))
      .send({ activityDays: 7, notificationDays: 7, exportHours: 1 });
    expect(updated.status).toBe(200);
    expect(updated.body.retention).toMatchObject({
      activityDays: 7,
      notificationDays: 7,
      exportHours: 1,
    });
  });

  it("queues a personal export, hides it from other users, and rejects early downloads", async () => {
    const requested = await request(app).post("/api/v1/privacy/exports").set(headers(memberToken));
    expect(requested.status).toBe(202);
    expect(requested.body.export.status).toBe("queued");
    const exportId = requested.body.export.id as string;

    const list = await request(app).get("/api/v1/privacy/exports").set(headers(memberToken));
    expect(list.status).toBe(200);
    expect(list.body.exports.some((entry: { id: string }) => entry.id === exportId)).toBe(true);

    const other = await request(app)
      .get(`/api/v1/privacy/exports/${exportId}`)
      .set(headers(foreignToken, foreignOrganizationId));
    expect(other.status).toBe(404);

    const download = await request(app)
      .get(`/api/v1/privacy/exports/${exportId}/download`)
      .set(headers(memberToken));
    expect([409, 410]).toContain(download.status);
  });

  it("disables an account, exposes the pending state on login, and allows cancellation", async () => {
    const requested = await request(app)
      .post("/api/v1/privacy/account-deletion")
      .set(headers(memberToken))
      .send({ password: PASSWORD, reason: "test" });
    expect(requested.status).toBe(202);
    expect(requested.body.deletion.status).toBe("pending");

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: memberEmail, password: PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe("ACCOUNT_DELETION_PENDING");

    const cancel = await request(app)
      .post("/api/v1/privacy/account-deletion/cancel")
      .send({ email: memberEmail, password: PASSWORD });
    expect(cancel.status).toBe(200);
    expect(cancel.body.deletion.status).toBe("cancelled");

    const after = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: memberEmail, password: PASSWORD });
    expect(after.status).toBe(200);
  });

  it("blocks the last owner from deleting their account", async () => {
    const denied = await request(app)
      .post("/api/v1/privacy/account-deletion")
      .set(headers(ownerToken))
      .send({ password: PASSWORD });
    expect(denied.status).toBe(409);
    expect(denied.body.code).toBe("LAST_OWNER");
  });

  it("runs retention cleanup and records the result", async () => {
    await prisma.activity.create({
      data: {
        eventId: `privacy-old-activity-${suffix}`,
        organizationId,
        actorId: ownerId,
        verb: "card.created",
        entityType: "card",
        entityId: memberId,
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
      },
    });
    await prisma.notification.create({
      data: {
        organizationId,
        userId: memberId,
        type: "assignment",
        title: "Old",
        body: "Old",
        dedupeKey: `privacy-old-notification-${suffix}`,
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
      },
    });
    await prisma.dataExport.create({
      data: {
        organizationId,
        userId: memberId,
        status: "failed",
        error: "old",
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
      },
    });

    const { getPrivacyServices } = await import("../src/modules/privacy/privacy.factory");
    const { service, queue } = await getPrivacyServices();

    try {
      const result = await service.cleanup(new Date());

      expect(result.activitiesDeleted).toBeGreaterThanOrEqual(1);
      expect(result.notificationsDeleted).toBeGreaterThanOrEqual(1);
      expect(result.exportsDeleted).toBeGreaterThanOrEqual(1);
    } finally {
      await queue.close();
    }

    await expect(
      prisma.activity.findUnique({ where: { eventId: `privacy-old-activity-${suffix}` } }),
    ).resolves.toBeNull();
    await expect(
      prisma.notification.findUnique({
        where: { dedupeKey: `privacy-old-notification-${suffix}` },
      }),
    ).resolves.toBeNull();
    expect(
      await prisma.auditLog.findFirst({
        where: { organizationId, action: "privacy.cleanup_completed" },
      }),
    ).not.toBeNull();
  });
});
