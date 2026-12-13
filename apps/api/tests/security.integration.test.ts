import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { totpCode } from "../src/lib/totp";
import { hashPassword } from "../src/modules/auth/password.service";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const PASSWORD = "correct horse battery staple";

describe.skipIf(!hasDatabase)("two-factor and audit integration", () => {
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
  const userIds: string[] = [];

  function headers(token: string) {
    return { Authorization: `Bearer ${token}`, "X-Organization-Id": organizationId };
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
    domain = `security-${suffix}.test`;
    const passwordHash = await hashPassword(PASSWORD);
    const organization = await prisma.organization.create({
      data: {
        name: `Security ${suffix}`,
        slug: `security-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });

    organizationId = organization.id;

    const owner = await prisma.user.create({
      data: {
        email: `security-owner-${suffix}@${domain}`,
        name: "Owner",
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });
    const member = await prisma.user.create({
      data: {
        email: `security-member-${suffix}@${domain}`,
        name: "Member",
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });

    memberId = member.id;
    memberEmail = member.email;
    userIds.push(owner.id, member.id);

    await prisma.membership.createMany({
      data: [
        { organizationId, userId: owner.id, role: "owner", status: "active" },
        { organizationId, userId: member.id, role: "member", status: "active" },
      ],
    });
    ownerToken = await accessTokens.sign(owner.id);
    memberToken = await accessTokens.sign(member.id);
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: organizationId } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("enrolls TOTP, challenges login, enforces single-use recovery codes, and audits the change", async () => {
    const enroll = await request(app).post("/api/v1/auth/2fa/enroll").set(headers(memberToken));
    expect(enroll.status).toBe(200);
    const secret = enroll.body.enrollment.secret as string;
    expect(enroll.body.enrollment.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    const invalid = await request(app)
      .post("/api/v1/auth/2fa/verify")
      .set(headers(memberToken))
      .send({ code: "000000" });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: "INVALID_TWO_FACTOR_CODE" });

    const verify = await request(app)
      .post("/api/v1/auth/2fa/verify")
      .set(headers(memberToken))
      .send({ code: totpCode(secret) });
    expect(verify.status).toBe(200);
    const recoveryCodes = verify.body.recoveryCodes as string[];
    expect(recoveryCodes).toHaveLength(10);

    const status = await request(app).get("/api/v1/auth/2fa/status").set(headers(memberToken));
    expect(status.status).toBe(200);
    expect(status.body.status).toMatchObject({ enabled: true, recoveryCodesRemaining: 10 });

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: memberEmail, password: PASSWORD });
    expect(login.status).toBe(202);
    expect(login.body.twoFactorRequired).toBe(true);
    const challengeToken = login.body.challengeToken as string;

    const wrongCode = await request(app)
      .post("/api/v1/auth/2fa/challenge")
      .send({ challengeToken, code: "000000" });
    expect(wrongCode.status).toBe(401);

    const challenge = await request(app)
      .post("/api/v1/auth/2fa/challenge")
      .send({ challengeToken, code: totpCode(secret) });
    expect(challenge.status).toBe(200);
    expect(challenge.body.user.email).toBe(memberEmail);
    const sessionToken = challenge.body.accessToken as string;

    const audit = await request(app)
      .get("/api/v1/audit-logs?action=auth.2fa.enabled")
      .set(headers(ownerToken));
    expect(audit.status).toBe(200);
    expect(audit.body.logs.length).toBeGreaterThan(0);
    expect(audit.body.logs[0]).toMatchObject({
      action: "auth.2fa.enabled",
      actorId: memberId,
      entityType: "user",
    });

    const forbidden = await request(app).get("/api/v1/audit-logs").set(headers(memberToken));
    expect(forbidden.status).toBe(403);

    const recoveryLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: memberEmail, password: PASSWORD });
    const recoveryChallenge = recoveryLogin.body.challengeToken as string;
    const recoveryUsed = await request(app)
      .post("/api/v1/auth/2fa/challenge")
      .send({ challengeToken: recoveryChallenge, recoveryCode: recoveryCodes[0] });
    expect(recoveryUsed.status).toBe(200);

    const reuseLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: memberEmail, password: PASSWORD });
    const reuse = await request(app).post("/api/v1/auth/2fa/challenge").send({
      challengeToken: reuseLogin.body.challengeToken,
      recoveryCode: recoveryCodes[0],
    });
    expect(reuse.status).toBe(401);

    const disable = await request(app)
      .post("/api/v1/auth/2fa/disable")
      .set(headers(sessionToken))
      .send({ password: PASSWORD });
    expect(disable.status).toBe(200);

    const afterDisable = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: memberEmail, password: PASSWORD });
    expect(afterDisable.status).toBe(200);
  });

  it("keeps audit rows immutable", async () => {
    const log = await prisma.auditLog.findFirst({ where: { organizationId } });

    expect(log).not.toBeNull();

    await expect(
      prisma.auditLog.update({
        where: { id: log?.id },
        data: { action: "tampered" },
      }),
    ).rejects.toThrow(/immutable/i);
  });
});
