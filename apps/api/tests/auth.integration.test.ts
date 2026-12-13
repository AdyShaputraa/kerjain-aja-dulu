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

  function sessionCookies(response: { headers: Record<string, unknown> }): {
    cookieHeader: string;
    csrfToken: string;
  } {
    const setCookies = (response.headers["set-cookie"] as unknown as string[]) ?? [];
    const refresh = setCookies.find((cookie) => cookie.startsWith("kad_refresh=")) ?? "";
    const csrf = setCookies.find((cookie) => cookie.startsWith("kad_csrf=")) ?? "";
    const cookieHeader = [refresh, csrf]
      .map((cookie) => cookie.split(";")[0] ?? cookie)
      .filter((cookie) => cookie.includes("="))
      .join("; ");
    const csrfToken = decodeURIComponent(csrf.split(";")[0]?.split("=")[1] ?? "");

    return { cookieHeader, csrfToken };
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
      rateLimiters: false,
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

    const csrfCookie = cookies.find((cookie) => cookie.startsWith("kad_csrf="));

    expect(csrfCookie).toBeDefined();
    expect(csrfCookie).not.toContain("HttpOnly");
    expect(csrfCookie).toContain("SameSite=Lax");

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
    const session = sessionCookies(login);

    expect(session.cookieHeader).toContain("kad_refresh=");

    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", session.cookieHeader)
      .set("X-CSRF-Token", session.csrfToken);

    expect(logout.status).toBe(204);

    const cleared = logout.headers["set-cookie"] as unknown as string[];

    expect(cleared.some((cookie) => cookie.startsWith("kad_refresh=;"))).toBe(true);
    expect(cleared.some((cookie) => cookie.startsWith("kad_csrf=;"))).toBe(true);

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
    const firstSession = sessionCookies(login);

    const rotated = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstSession.cookieHeader)
      .set("X-CSRF-Token", firstSession.csrfToken);

    expect(rotated.status).toBe(200);
    expect(rotated.body.tokenType).toBe("Bearer");
    expect(rotated.body.expiresIn).toBe(900);
    expect(typeof rotated.body.accessToken).toBe("string");

    const secondSession = sessionCookies(rotated);

    expect(secondSession.cookieHeader).toContain("kad_refresh=");
    expect(secondSession.cookieHeader).not.toBe(firstSession.cookieHeader);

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

    const reuse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", firstSession.cookieHeader)
      .set("X-CSRF-Token", firstSession.csrfToken);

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
    const session = sessionCookies(login);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });

    await prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", session.cookieHeader)
      .set("X-CSRF-Token", session.csrfToken);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_REFRESH_TOKEN");
    expect((response.headers["set-cookie"] as unknown as string[])[0]).toContain("kad_refresh=;");
  });

  it("rejects refresh without a cookie", async () => {
    const response = await request(app).post("/api/v1/auth/refresh");

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_REFRESH_TOKEN");
  });

  it("rejects cookie-based refresh and logout without a CSRF token", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const session = sessionCookies(login);

    const refresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", session.cookieHeader);
    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", session.cookieHeader);

    expect(refresh.status).toBe(403);
    expect(refresh.body.code).toBe("INVALID_CSRF_TOKEN");
    expect(logout.status).toBe(403);
    expect(logout.body.code).toBe("INVALID_CSRF_TOKEN");
  });

  it("rate limits repeated login attempts and sets Retry-After", async () => {
    const [{ createApp }, { createMemoryRateLimiter }, { createRateLimitMiddleware }] =
      await Promise.all([
        import("../src/app"),
        import("../src/lib/rate-limit"),
        import("../src/middleware/rate-limit"),
      ]);
    const limiter = createMemoryRateLimiter({ limit: 2, windowSeconds: 60 });
    const middleware = createRateLimitMiddleware([{ limiter, key: () => "rate-limit-test" }]);
    const limitedApp = createApp({
      mailer: mailer.mailer,
      oauthClients: { google: oauthClient },
      rateLimiters: {
        login: middleware,
        register: middleware,
        forgot: middleware,
        reset: middleware,
        refresh: middleware,
        resend: middleware,
        changePassword: middleware,
      },
    });
    const email = nextEmail();

    const first = await request(limitedApp)
      .post("/api/v1/auth/login")
      .send({ email, password: "wrong password" });
    const second = await request(limitedApp)
      .post("/api/v1/auth/login")
      .send({ email, password: "wrong password" });
    const third = await request(limitedApp)
      .post("/api/v1/auth/login")
      .send({ email, password: "wrong password" });

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(429);
    expect(third.body.code).toBe("RATE_LIMITED");
    expect(Number(third.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("rate limits repeated verification email resends", async () => {
    const [{ createApp }, { createMemoryRateLimiter }, { createRateLimitMiddleware }] =
      await Promise.all([
        import("../src/app"),
        import("../src/lib/rate-limit"),
        import("../src/middleware/rate-limit"),
      ]);
    const limiter = createMemoryRateLimiter({ limit: 2, windowSeconds: 60 });
    const middleware = createRateLimitMiddleware([
      { limiter, key: () => "resend-rate-limit-test" },
    ]);
    const limitedApp = createApp({
      mailer: mailer.mailer,
      oauthClients: { google: oauthClient },
      rateLimiters: {
        login: middleware,
        register: middleware,
        forgot: middleware,
        reset: middleware,
        refresh: middleware,
        resend: middleware,
        changePassword: middleware,
      },
    });
    const email = nextEmail();

    const responses = [];

    for (let attempt = 0; attempt < 3; attempt += 1) {
      responses.push(
        await request(limitedApp).post("/api/v1/auth/resend-verification").send({ email }),
      );
    }

    expect(responses.map((response) => response.status)).toEqual([202, 202, 429]);
    expect(responses[2]?.body.code).toBe("RATE_LIMITED");
  });

  it("sets baseline security headers", async () => {
    const response = await request(app).get("/health");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBeDefined();
    expect(response.headers["referrer-policy"]).toBeDefined();
  });

  it("serializes concurrent refreshes with the same token", async () => {
    const email = nextEmail();

    await registerAndVerify(email);

    const login = await request(app).post("/api/v1/auth/login").send({ email, password });
    const session = sessionCookies(login);

    const responses = await Promise.all([
      request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", session.cookieHeader)
        .set("X-CSRF-Token", session.csrfToken),
      request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", session.cookieHeader)
        .set("X-CSRF-Token", session.csrfToken),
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
    const session = sessionCookies(login);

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

    const refresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", session.cookieHeader)
      .set("X-CSRF-Token", session.csrfToken);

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
    const oauthSession = sessionCookies(callback);

    expect(callback.status).toBe(302);
    expect(location).toBe("http://localhost:3000/auth/callback?status=ok");
    expect(oauthSession.cookieHeader).toContain("kad_refresh=");
    expect(oauthSession.csrfToken).not.toBe("");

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
      .set("Cookie", oauthSession.cookieHeader)
      .set("X-CSRF-Token", oauthSession.csrfToken);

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

const hasRedis = Boolean(process.env["REDIS_URL"]);

describe.skipIf(!hasDatabase || !hasRedis)("redis rate limiter", () => {
  it("shares counters between instances", async () => {
    const [{ redis }, { createRedisRateLimiter }] = await Promise.all([
      import("../src/lib/redis"),
      import("../src/lib/rate-limit"),
    ]);
    const client = redis.duplicate();
    const prefix = `test:rate-limit:${Date.now()}`;
    const first = createRedisRateLimiter({
      client,
      limit: 2,
      windowSeconds: 60,
      prefix,
    });
    const second = createRedisRateLimiter({
      client,
      limit: 2,
      windowSeconds: 60,
      prefix,
    });

    await expect(first.consume("shared")).resolves.toMatchObject({ allowed: true });
    await expect(second.consume("shared")).resolves.toMatchObject({ allowed: true });

    const blocked = await first.consume("shared");

    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    await client.del(`${prefix}:shared`);
    await client.quit();
  });
});
