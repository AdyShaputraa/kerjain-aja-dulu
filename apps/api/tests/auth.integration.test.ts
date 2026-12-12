import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createFakeMailer, extractToken } from "./fake-mailer";

import type { FakeMailer } from "./fake-mailer";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const suffix = Date.now();
const domain = `auth-${suffix}.test`;
const password = "correct horse battery staple";

describe.skipIf(!hasDatabase)("auth registration and verification", () => {
  let app: Express;
  let prisma: PrismaClient;
  let mailer: FakeMailer;
  let organizationId: string;
  let emailCounter = 0;

  function nextEmail(): string {
    emailCounter += 1;

    return `member-${emailCounter}@${domain}`;
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
    ]);

    prisma = client;
    mailer = createFakeMailer();
    app = createApp({ mailer: mailer.mailer });

    const organization = await prisma.organization.create({
      data: {
        name: "Auth integration",
        slug: `auth-integration-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });

    organizationId = organization.id;
  });

  afterAll(async () => {
    if (!prisma || !organizationId) {
      return;
    }

    await prisma.user.deleteMany({
      where: { email: { endsWith: `@${domain}` } },
    });
    await prisma.organization.deleteMany({
      where: { id: organizationId },
    });
    await prisma.$disconnect();
  });

  it("returns RFC 7807 validation details for invalid input", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "not-an-email", password: "short" });

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body).toMatchObject({
      code: "VALIDATION_ERROR",
      status: 400,
      title: "Validation Error",
    });
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "email" }),
        expect.objectContaining({ path: "password" }),
      ]),
    );
  });

  it("registers an unverified user, sends a token, and verifies the email", async () => {
    const email = nextEmail();
    const registerResponse = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: email.toUpperCase(), password, name: "Integration Member" });

    expect(registerResponse.status).toBe(201);
    expect(registerResponse.body).toEqual({ status: "pending_verification" });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const membership = await prisma.membership.findFirstOrThrow({
      where: { userId: user.id },
    });
    const storedToken = await prisma.emailVerificationToken.findFirstOrThrow({
      where: { userId: user.id },
    });
    const message = mailer.messages.find((candidate) => candidate.to === email);
    const token = extractToken(message);

    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash?.startsWith("$argon2id$")).toBe(true);
    expect(user.passwordHash).not.toBe(password);
    expect(membership.organizationId).toBe(organizationId);
    expect(membership.status).toBe("invited");
    expect(storedToken.tokenHash).not.toBe(token);
    expect(storedToken.tokenHash).toHaveLength(64);

    const verifyResponse = await request(app).post("/api/v1/auth/verify-email").send({ token });

    expect(verifyResponse.status).toBe(200);
    expect(verifyResponse.body).toEqual({ status: "verified" });

    const verifiedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const activatedMembership = await prisma.membership.findUniqueOrThrow({
      where: { id: membership.id },
    });
    const usedToken = await prisma.emailVerificationToken.findUniqueOrThrow({
      where: { id: storedToken.id },
    });

    expect(verifiedUser.emailVerifiedAt).not.toBeNull();
    expect(activatedMembership.status).toBe("active");
    expect(usedToken.usedAt).not.toBeNull();

    const replayResponse = await request(app).post("/api/v1/auth/verify-email").send({ token });

    expect(replayResponse.status).toBe(400);
    expect(replayResponse.body.code).toBe("INVALID_VERIFICATION_TOKEN");
  });

  it("rejects a duplicate registration with 409", async () => {
    const email = nextEmail();

    await request(app).post("/api/v1/auth/register").send({ email, password });
    const response = await request(app).post("/api/v1/auth/register").send({ email, password });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      code: "EMAIL_ALREADY_REGISTERED",
      title: "Conflict",
    });
    await expect(prisma.user.count({ where: { email } })).resolves.toBe(1);
  });

  it("rejects a domain outside the organization allowlist", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: `member@blocked-${suffix}.test`, password });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({
      code: "EMAIL_DOMAIN_NOT_ALLOWED",
      status: 403,
    });
  });

  it("rejects an expired verification token", async () => {
    const email = nextEmail();

    await request(app).post("/api/v1/auth/register").send({ email, password });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const message = mailer.messages.find((candidate) => candidate.to === email);
    const token = extractToken(message);

    await prisma.emailVerificationToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await request(app).post("/api/v1/auth/verify-email").send({ token });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_VERIFICATION_TOKEN");
  });

  it("resends verification for unverified accounts and invalidates the old token", async () => {
    const email = nextEmail();

    await request(app).post("/api/v1/auth/register").send({ email, password });
    const oldToken = extractToken(mailer.messages.find((candidate) => candidate.to === email));

    const resendResponse = await request(app)
      .post("/api/v1/auth/resend-verification")
      .send({ email });

    expect(resendResponse.status).toBe(202);
    expect(resendResponse.body).toEqual({ status: "sent" });
    expect(mailer.messages.filter((candidate) => candidate.to === email)).toHaveLength(2);

    const newToken = extractToken(
      mailer.messages.filter((candidate) => candidate.to === email).at(-1),
    );

    expect(newToken).not.toBe(oldToken);

    const oldTokenResponse = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: oldToken });

    expect(oldTokenResponse.status).toBe(400);

    const newTokenResponse = await request(app)
      .post("/api/v1/auth/verify-email")
      .send({ token: newToken });

    expect(newTokenResponse.status).toBe(200);
  });

  it("responds generically when resending to an unknown email", async () => {
    const response = await request(app)
      .post("/api/v1/auth/resend-verification")
      .send({ email: `ghost-${suffix}@${domain}` });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ status: "sent" });
  });
});
