import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createFakeMailer, extractToken } from "./fake-mailer";

import type { OAuthClient, OAuthProfile } from "../src/modules/auth/auth.oauth";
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
  let oauthProfile: OAuthProfile;

  const oauthClient: OAuthClient = {
    createAuthorizationUrl: ({ state, codeChallenge, redirectUri }) => {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");

      url.searchParams.set("state", state);
      url.searchParams.set("code_challenge", codeChallenge);
      url.searchParams.set("redirect_uri", redirectUri);

      return url.toString();
    },
    exchangeCode: async () => oauthProfile,
  };

  function nextEmail(): string {
    emailCounter += 1;

    return `member-${emailCounter}@${domain}`;
  }

  async function startOAuth(): Promise<{ state: string; cookies: string }> {
    const response = await request(app).get("/api/v1/auth/oauth/google");
    const location = new URL(response.headers["location"] as string);
    const state = location.searchParams.get("state") ?? "";
    const cookies = (response.headers["set-cookie"] as unknown as string[])
      .map((cookie) => cookie.split(";")[0])
      .join("; ");

    return { state, cookies };
  }

  async function completeOAuth(state: string, cookies: string) {
    return request(app)
      .get(`/api/v1/auth/oauth/google/callback?state=${encodeURIComponent(state)}&code=code`)
      .set("Cookie", cookies);
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
    ]);

    prisma = client;
    mailer = createFakeMailer();
    oauthProfile = {
      providerAccountId: `google-${suffix}`,
      email: nextEmail(),
      emailVerified: true,
      name: "OAuth User",
    };
    app = createApp({
      mailer: mailer.mailer,
      oauthClients: { google: oauthClient },
    });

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

  async function registerAndVerify(email: string): Promise<void> {
    await request(app).post("/api/v1/auth/register").send({ email, password, name: "Login User" });

    const latest = mailer.messages.filter((candidate) => candidate.to === email).at(-1);
    const token = extractToken(latest);

    await request(app).post("/api/v1/auth/verify-email").send({ token });
  }

  it("logs in, returns an access token, and reads the profile", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });

    expect(login.status).toBe(200);
    expect(login.body).toMatchObject({
      tokenType: "Bearer",
      expiresIn: 900,
      user: { email, name: "Login User" },
    });
    expect(typeof login.body.accessToken).toBe("string");

    const cookies = login.headers["set-cookie"] as unknown as string[];

    expect(cookies[0]).toContain("kad_refresh=");
    expect(cookies[0]).toContain("HttpOnly");
    expect(cookies[0]).toContain("SameSite=Lax");
    expect(cookies[0]).toContain("Path=/");

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${login.body.accessToken}`);

    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email, name: "Login User" });
    expect(me.body.user.emailVerifiedAt).not.toBeNull();
    expect(me.body.memberships).toEqual([
      expect.objectContaining({
        organizationId,
        organizationSlug: `auth-integration-${suffix}`,
        role: "member",
        status: "active",
      }),
    ]);
  });

  it("returns a generic 401 for invalid credentials", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "wrong password" });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      code: "INVALID_CREDENTIALS",
      detail: "Invalid email or password.",
    });
  });

  it("rejects login for an unverified account", async () => {
    const email = nextEmail();

    await request(app).post("/api/v1/auth/register").send({ email, password });

    const response = await request(app).post("/api/v1/auth/login").send({ email, password });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("rejects /me without a valid access token", async () => {
    const missing = await request(app).get("/api/v1/auth/me");
    const invalid = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", "Bearer not-a-jwt");

    expect(missing.status).toBe(401);
    expect(missing.body.code).toBe("UNAUTHENTICATED");
    expect(invalid.status).toBe(401);
  });

  it("logs out, clears the cookie, and revokes the refresh family", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const cookie = (login.headers["set-cookie"] as unknown as string[])[0]?.split(";")[0] ?? "";

    expect(cookie).toContain("kad_refresh=");

    const logout = await request(app).post("/api/v1/auth/logout").set("Cookie", cookie);

    expect(logout.status).toBe(204);
    expect((logout.headers["set-cookie"] as unknown as string[])[0]).toContain("kad_refresh=;");

    const tokens = await prisma.refreshToken.findMany({
      where: { user: { email } },
    });

    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.every((token) => token.revokedAt !== null)).toBe(true);

    const withoutCookie = await request(app).post("/api/v1/auth/logout");

    expect(withoutCookie.status).toBe(204);
  });

  it("rotates the refresh token and revokes the family on reuse", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const firstCookie =
      (login.headers["set-cookie"] as unknown as string[])[0]?.split(";")[0] ?? "";

    const rotated = await request(app).post("/api/v1/auth/refresh").set("Cookie", firstCookie);

    expect(rotated.status).toBe(200);
    expect(rotated.body.tokenType).toBe("Bearer");
    expect(rotated.body.expiresIn).toBe(900);
    expect(typeof rotated.body.accessToken).toBe("string");

    const secondCookie =
      (rotated.headers["set-cookie"] as unknown as string[])[0]?.split(";")[0] ?? "";

    expect(secondCookie).toContain("kad_refresh=");
    expect(secondCookie).not.toBe(firstCookie);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const tokens = await prisma.refreshToken.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
    });

    expect(tokens).toHaveLength(2);
    expect(tokens[0]?.revokedAt).not.toBeNull();
    expect(tokens[0]?.replacedById).toBe(tokens[1]?.id);
    expect(tokens[1]?.revokedAt).toBeNull();
    expect(tokens[0]?.familyId).toBe(tokens[1]?.familyId);

    const reuse = await request(app).post("/api/v1/auth/refresh").set("Cookie", firstCookie);

    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe("INVALID_REFRESH_TOKEN");
    expect((reuse.headers["set-cookie"] as unknown as string[])[0]).toContain("kad_refresh=;");

    const revoked = await prisma.refreshToken.findMany({
      where: { userId: user.id },
    });

    expect(revoked.every((token) => token.revokedAt !== null)).toBe(true);
  });

  it("rejects an expired refresh token and clears the cookie", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const cookie = (login.headers["set-cookie"] as unknown as string[])[0]?.split(";")[0] ?? "";
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });

    await prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_REFRESH_TOKEN");
    expect((response.headers["set-cookie"] as unknown as string[])[0]).toContain("kad_refresh=;");
  });

  it("rejects refresh without a cookie", async () => {
    const response = await request(app).post("/api/v1/auth/refresh");

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_REFRESH_TOKEN");
  });

  it("serializes concurrent refreshes with the same token", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const cookie = (login.headers["set-cookie"] as unknown as string[])[0]?.split(";")[0] ?? "";

    const responses = await Promise.all([
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
    ]);
    const statuses = responses.map((response) => response.status).sort();

    expect(statuses).toEqual([200, 401]);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const tokens = await prisma.refreshToken.findMany({ where: { userId: user.id } });
    const active = tokens.filter((token) => token.revokedAt === null);

    expect(active).toHaveLength(0);
  });

  it("resets the password, revokes sessions, and blocks token reuse", async () => {
    const email = nextEmail();
    const newPassword = "a new correct horse battery staple";

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });

    expect(login.status).toBe(200);

    const forgot = await request(app).post("/api/v1/auth/forgot-password").send({ email });

    expect(forgot.status).toBe(202);
    expect(forgot.body).toEqual({ status: "accepted" });

    const resetToken = extractToken(
      mailer.messages.filter((candidate) => candidate.to === email).at(-1),
    );
    const reset = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, password: newPassword });

    expect(reset.status).toBe(200);
    expect(reset.body).toEqual({ status: "password_reset" });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const tokens = await prisma.refreshToken.findMany({ where: { userId: user.id } });

    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.every((token) => token.revokedAt !== null)).toBe(true);

    const oldPassword = await request(app).post("/api/v1/auth/login").send({ email, password });

    expect(oldPassword.status).toBe(401);

    const newPasswordLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: newPassword });

    expect(newPasswordLogin.status).toBe(200);

    const reuse = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, password: "another correct horse battery" });

    expect(reuse.status).toBe(400);
    expect(reuse.body.code).toBe("INVALID_RESET_TOKEN");
  });

  it("rejects an expired password reset token", async () => {
    const email = nextEmail();

    await registerAndVerify(email);
    await request(app).post("/api/v1/auth/forgot-password").send({ email });

    const resetToken = extractToken(
      mailer.messages.filter((candidate) => candidate.to === email).at(-1),
    );
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });

    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, password: "another correct horse battery" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_RESET_TOKEN");
  });

  it("responds generically to forgot-password for unknown emails", async () => {
    const before = mailer.messages.length;
    const response = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: `ghost-${suffix}@${domain}` });

    expect(response.status).toBe(202);
    expect(mailer.messages.length).toBe(before);
  });

  it("changes the password with the current password and revokes sessions", async () => {
    const email = nextEmail();
    const newPassword = "a changed correct horse battery";

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const accessToken = login.body.accessToken as string;
    const cookie = (login.headers["set-cookie"] as unknown as string[])[0]?.split(";")[0] ?? "";

    const wrongCurrent = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ currentPassword: "wrong password", newPassword });

    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.code).toBe("INVALID_CURRENT_PASSWORD");

    const changed = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ currentPassword: password, newPassword });

    expect(changed.status).toBe(200);
    expect(changed.body).toEqual({ status: "password_changed" });

    const oldPassword = await request(app).post("/api/v1/auth/login").send({ email, password });

    expect(oldPassword.status).toBe(401);

    const newPasswordLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: newPassword });

    expect(newPasswordLogin.status).toBe(200);

    const refresh = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie);

    expect(refresh.status).toBe(401);
  });

  it("rejects change-password without an access token", async () => {
    const response = await request(app)
      .post("/api/v1/auth/change-password")
      .send({ currentPassword: password, newPassword: "another correct horse battery" });

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHENTICATED");
  });

  it("starts and completes an OAuth login with state and PKCE", async () => {
    const email = nextEmail();

    oauthProfile = {
      providerAccountId: `google-login-${suffix}`,
      email,
      emailVerified: true,
      name: "OAuth Login",
    };

    const { state, cookies } = await startOAuth();

    expect(cookies).toContain("kad_oauth_state=");
    expect(cookies).toContain("kad_oauth_verifier=");

    const callback = await completeOAuth(state, cookies);
    const location = callback.headers["location"] as string;
    const refreshCookie = (callback.headers["set-cookie"] as unknown as string[]).find((cookie) =>
      cookie.startsWith("kad_refresh="),
    );

    expect(callback.status).toBe(302);
    expect(location).toBe("http://localhost:3000/auth/callback?status=ok");
    expect(refreshCookie).toBeDefined();

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const account = await prisma.account.findUniqueOrThrow({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: `google-login-${suffix}`,
        },
      },
    });
    const membership = await prisma.membership.findFirstOrThrow({ where: { userId: user.id } });

    expect(account.userId).toBe(user.id);
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(membership.status).toBe("active");

    const refresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", (refreshCookie ?? "").split(";")[0] ?? "");

    expect(refresh.status).toBe(200);

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refresh.body.accessToken}`);

    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
  });

  it("rejects an OAuth callback with an invalid state", async () => {
    const { cookies } = await startOAuth();
    const response = await completeOAuth("wrong-state", cookies);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_OAUTH_STATE");
    expect(
      (response.headers["set-cookie"] as unknown as string[] | undefined)?.some((cookie) =>
        cookie.startsWith("kad_refresh="),
      ),
    ).not.toBe(true);
  });

  it("links an existing invited account instead of creating a duplicate", async () => {
    const email = nextEmail();
    const existing = await prisma.user.create({
      data: { email, name: "Invited User" },
    });

    await prisma.membership.create({
      data: {
        organizationId,
        userId: existing.id,
        role: "member",
        status: "invited",
      },
    });

    oauthProfile = {
      providerAccountId: `google-link-${suffix}`,
      email,
      emailVerified: true,
      name: "Linked User",
    };

    const { state, cookies } = await startOAuth();
    const callback = await completeOAuth(state, cookies);

    expect(callback.status).toBe(302);
    expect(callback.headers["location"]).toBe("http://localhost:3000/auth/callback?status=ok");

    const users = await prisma.user.findMany({ where: { email } });
    const account = await prisma.account.findUniqueOrThrow({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: `google-link-${suffix}`,
        },
      },
    });
    const membership = await prisma.membership.findFirstOrThrow({
      where: { userId: existing.id },
    });
    const linkedUser = await prisma.user.findUniqueOrThrow({ where: { id: existing.id } });

    expect(users).toHaveLength(1);
    expect(account.userId).toBe(existing.id);
    expect(membership.status).toBe("active");
    expect(linkedUser.emailVerifiedAt).not.toBeNull();
  });

  it("redirects a disallowed OAuth domain to the login error page", async () => {
    const email = `blocked-${suffix}@blocked-${suffix}.test`;

    oauthProfile = {
      providerAccountId: `google-blocked-${suffix}`,
      email,
      emailVerified: true,
    };

    const { state, cookies } = await startOAuth();
    const callback = await completeOAuth(state, cookies);

    expect(callback.status).toBe(302);
    expect(callback.headers["location"]).toBe(
      "http://localhost:3000/login?error=domain_not_allowed",
    );
    await expect(prisma.user.count({ where: { email } })).resolves.toBe(0);
  });

  it("redirects an unverified OAuth email to the login error page", async () => {
    oauthProfile = {
      providerAccountId: `google-unverified-${suffix}`,
      email: nextEmail(),
      emailVerified: false,
    };

    const { state, cookies } = await startOAuth();
    const callback = await completeOAuth(state, cookies);

    expect(callback.status).toBe(302);
    expect(callback.headers["location"]).toBe(
      "http://localhost:3000/login?error=email_not_verified",
    );
  });
});
