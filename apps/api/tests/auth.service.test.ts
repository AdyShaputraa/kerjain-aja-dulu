import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import {
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
} from "../src/lib/contracts/auth";
import { createAuthService, OAuthFlowError } from "../src/modules/auth/auth.service";
import { hashToken } from "../src/modules/auth/auth.tokens";
import { DUMMY_PASSWORD_HASH } from "../src/modules/auth/password.service";

import type { MailMessage, Mailer } from "../src/lib/mailer";
import type { AccessTokenService } from "../src/modules/auth/auth.jwt";
import type { OAuthClients, OAuthProfile } from "../src/modules/auth/auth.oauth";
import type {
  AuthRepository,
  AuthUserRecord,
  CreatePendingRegistrationInput,
  MeRecord,
  UserCredentialsRecord,
  VerificationTokenRecord,
} from "../src/modules/auth/auth.repository";
import type { Logger } from "pino";

const now = new Date("2026-12-12T08:00:00.000Z");
const token = "test-verification-token-value";

const user: AuthUserRecord = {
  id: "user-1",
  email: "member@example.com",
  name: "Member",
  emailVerifiedAt: null,
  deletedAt: null,
};

function createRepository(overrides: Partial<AuthRepository> = {}): AuthRepository {
  return {
    findOrganizationByEmailDomain: async () => null,
    findAuthUserByEmail: async () => null,
    findUserCredentialsByEmail: async () => null,
    createPendingRegistration: async () => user,
    deleteUserById: async () => undefined,
    createVerificationToken: async () => undefined,
    invalidateVerificationTokens: async () => undefined,
    findVerificationToken: async () => null,
    consumeVerificationToken: async () => true,
    createRefreshToken: async () => undefined,
    findRefreshToken: async () => null,
    revokeRefreshTokenFamily: async () => undefined,
    rotateRefreshToken: async () => ({ status: "not_found" }),
    createPasswordResetToken: async () => undefined,
    invalidatePasswordResetTokens: async () => undefined,
    findPasswordResetToken: async () => null,
    consumePasswordResetToken: async () => true,
    findUserPasswordById: async () => null,
    updatePasswordAndRevokeSessions: async () => undefined,
    findOAuthAccount: async () => null,
    findAuthUserById: async () => null,
    createOAuthUser: async () => user,
    linkOAuthAccount: async () => undefined,
    listMembershipStatuses: async () => [],
    activateMemberships: async () => undefined,
    ensureOAuthMembership: async () => undefined,
    markUserEmailVerified: async () => undefined,
    findMe: async () => null,
    ...overrides,
  };
}

function createMailer(): { mailer: Mailer; messages: MailMessage[] } {
  const messages: MailMessage[] = [];

  return {
    messages,
    mailer: {
      async send(message: MailMessage) {
        messages.push(message);
      },
    },
  };
}

function createLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
  } satisfies Pick<Logger, "info" | "warn">;
}

function createAccessTokens(overrides: Partial<AccessTokenService> = {}): AccessTokenService {
  return {
    ttlSeconds: 900,
    sign: async (userId: string) => `access-${userId}`,
    verify: async (value: string) => (value === "valid-access-token" ? user.id : null),
    ...overrides,
  };
}

function createService(
  repository: AuthRepository,
  mailer: Mailer,
  logger: Pick<Logger, "info" | "warn">,
  accessTokens: AccessTokenService = createAccessTokens(),
  generateToken: () => string = () => token,
  oauthClients: OAuthClients = {},
) {
  return createAuthService({
    repository,
    mailer,
    logger,
    accessTokens,
    oauthClients,
    appUrl: "http://localhost:3000",
    now: () => now,
    generateToken,
  });
}

const allowedOrganization = { id: "org-1", defaultRole: "member" as const };

describe("AuthService registration", () => {
  it("creates an unverified user and sends a single-use hashed token", async () => {
    const createPendingRegistration = vi.fn(
      async (_input: CreatePendingRegistrationInput): Promise<AuthUserRecord> => user,
    );
    const repository = createRepository({
      findOrganizationByEmailDomain: async () => allowedOrganization,
      createPendingRegistration,
    });
    const { mailer, messages } = createMailer();
    const logger = createLogger();
    const service = createService(repository, mailer, logger);

    await expect(
      service.register({
        email: "  Member@Example.com ",
        password: "correct horse battery staple",
        name: "Member",
      }),
    ).resolves.toEqual({ status: "pending_verification" });

    expect(createPendingRegistration).toHaveBeenCalledOnce();

    const input = createPendingRegistration.mock.calls[0]?.[0] as CreatePendingRegistrationInput;

    expect(input).toMatchObject({
      email: "member@example.com",
      name: "Member",
      organizationId: "org-1",
      role: "member",
      tokenHash: hashToken(token),
    });
    expect(input.passwordHash).not.toBe("correct horse battery staple");
    expect(input.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(input.tokenExpiresAt).toEqual(new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS));

    expect(messages).toHaveLength(1);
    expect(messages[0]?.to).toBe("member@example.com");
    expect(messages[0]?.text).toContain("/verify-email?token=test-verification-token-value");
    expect(messages[0]?.text).not.toContain(hashToken(token));

    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "auth.registration.requested",
        userId: user.id,
        organizationId: "org-1",
      }),
      "Auth event",
    );
  });

  it("rejects an email domain that is not allowed", async () => {
    const createPendingRegistration = vi.fn();
    const repository = createRepository({ createPendingRegistration });
    const { mailer, messages } = createMailer();
    const service = createService(repository, mailer, createLogger());

    const error = await service
      .register({ email: "member@blocked.example", password: "correct horse battery staple" })
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 403, code: "EMAIL_DOMAIN_NOT_ALLOWED" });
    expect(createPendingRegistration).not.toHaveBeenCalled();
    expect(messages).toHaveLength(0);
  });

  it("rejects a duplicate email without revealing verification state", async () => {
    const repository = createRepository({
      findOrganizationByEmailDomain: async () => allowedOrganization,
      findAuthUserByEmail: async () => user,
    });
    const { mailer } = createMailer();
    const service = createService(repository, mailer, createLogger());

    const error = await service
      .register({ email: "member@example.com", password: "correct horse battery staple" })
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 409, code: "EMAIL_ALREADY_REGISTERED" });
    expect((error as AppError).detail).not.toMatch(/verified|verification/i);
  });

  it("rolls back the user when the verification email cannot be delivered", async () => {
    const deleteUserById = vi.fn(async () => undefined);
    const repository = createRepository({
      findOrganizationByEmailDomain: async () => allowedOrganization,
      deleteUserById,
    });
    const logger = createLogger();
    const mailer: Mailer = {
      send: async () => {
        throw new Error("smtp down");
      },
    };
    const service = createService(repository, mailer, logger);

    const error = await service
      .register({ email: "member@example.com", password: "correct horse battery staple" })
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 502, code: "EMAIL_DELIVERY_FAILED" });
    expect(deleteUserById).toHaveBeenCalledWith(user.id);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.registration.email_failed" }),
      expect.any(String),
    );
  });

  it("maps a unique constraint race to 409", async () => {
    const repository = createRepository({
      findOrganizationByEmailDomain: async () => allowedOrganization,
      createPendingRegistration: async () => {
        throw Object.assign(new Error("duplicate"), { code: "P2002" });
      },
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(
      service.register({ email: "member@example.com", password: "correct horse battery staple" }),
    ).rejects.toMatchObject({ status: 409, code: "EMAIL_ALREADY_REGISTERED" });
  });

  it("reports delivery failure even when the rollback also fails", async () => {
    const repository = createRepository({
      findOrganizationByEmailDomain: async () => allowedOrganization,
      deleteUserById: async () => {
        throw new Error("delete failed");
      },
    });
    const logger = createLogger();
    const mailer: Mailer = {
      send: async () => {
        throw new Error("smtp down");
      },
    };
    const service = createService(repository, mailer, logger);

    await expect(
      service.register({ email: "member@example.com", password: "correct horse battery staple" }),
    ).rejects.toMatchObject({ status: 502, code: "EMAIL_DELIVERY_FAILED" });

    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.registration.rollback_failed" }),
      "Could not roll back registration",
    );
  });
});

describe("AuthService email verification", () => {
  function tokenRecord(overrides: Partial<VerificationTokenRecord> = {}): VerificationTokenRecord {
    return {
      id: "token-1",
      userId: user.id,
      expiresAt: new Date(now.getTime() + 60_000),
      usedAt: null,
      user,
      ...overrides,
    };
  }

  it("consumes a valid token and activates the membership", async () => {
    const consumeVerificationToken = vi.fn(async () => true);
    const repository = createRepository({
      findVerificationToken: async () => tokenRecord(),
      consumeVerificationToken,
    });
    const logger = createLogger();
    const service = createService(repository, createMailer().mailer, logger);

    await expect(service.verifyEmail({ token })).resolves.toEqual({ status: "verified" });

    expect(consumeVerificationToken).toHaveBeenCalledWith("token-1", user.id, now);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.email.verified", userId: user.id }),
      "Auth event",
    );
  });

  it.each([
    ["unknown", null],
    ["already used", tokenRecord({ usedAt: now })],
    ["expired", tokenRecord({ expiresAt: new Date(now.getTime() - 1) })],
    ["deleted user", tokenRecord({ user: { ...user, deletedAt: now } })],
  ])("rejects a %s token", async (_label, record) => {
    const consumeVerificationToken = vi.fn(async () => true);
    const repository = createRepository({
      findVerificationToken: async () => record,
      consumeVerificationToken,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    const error = await service.verifyEmail({ token }).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 400, code: "INVALID_VERIFICATION_TOKEN" });
    expect(consumeVerificationToken).not.toHaveBeenCalled();
  });

  it("rejects the token when a concurrent request already consumed it", async () => {
    const repository = createRepository({
      findVerificationToken: async () => tokenRecord(),
      consumeVerificationToken: async () => false,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.verifyEmail({ token })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_VERIFICATION_TOKEN",
    });
  });
});

describe("AuthService resend verification", () => {
  it("responds generically for unknown emails without sending mail", async () => {
    const { mailer, messages } = createMailer();
    const service = createService(createRepository(), mailer, createLogger());

    await expect(service.resendVerification({ email: "ghost@example.com" })).resolves.toEqual({
      status: "sent",
    });
    expect(messages).toHaveLength(0);
  });

  it("does not resend for verified users", async () => {
    const { mailer, messages } = createMailer();
    const repository = createRepository({
      findAuthUserByEmail: async () => ({ ...user, emailVerifiedAt: now }),
    });
    const service = createService(repository, mailer, createLogger());

    await expect(service.resendVerification({ email: user.email })).resolves.toEqual({
      status: "sent",
    });
    expect(messages).toHaveLength(0);
  });

  it("invalidates old tokens, stores only the new hash, and sends a new link", async () => {
    const invalidateVerificationTokens = vi.fn(async () => undefined);
    const createVerificationToken = vi.fn(async () => undefined);
    const repository = createRepository({
      findAuthUserByEmail: async () => user,
      invalidateVerificationTokens,
      createVerificationToken,
    });
    const { mailer, messages } = createMailer();
    const service = createService(repository, mailer, createLogger());

    await expect(service.resendVerification({ email: user.email })).resolves.toEqual({
      status: "sent",
    });

    expect(invalidateVerificationTokens).toHaveBeenCalledWith(user.id, now);
    expect(createVerificationToken).toHaveBeenCalledWith({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
    });
    expect(messages[0]?.text).toContain(token);
  });

  it("keeps the response generic when the resend email fails", async () => {
    const logger = createLogger();
    const repository = createRepository({
      findAuthUserByEmail: async () => user,
    });
    const mailer: Mailer = {
      send: async () => {
        throw new Error("smtp down");
      },
    };
    const service = createService(repository, mailer, logger);

    await expect(service.resendVerification({ email: user.email })).resolves.toEqual({
      status: "sent",
    });

    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "auth.verification.resend_failed",
        userId: user.id,
      }),
      "Verification email could not be sent",
    );
  });
});

const loginPassword = "kerjain-timing-dummy-password";

const verifiedCredentials: UserCredentialsRecord = {
  ...user,
  emailVerifiedAt: now,
  locale: "id",
  timezone: "Asia/Jakarta",
  passwordHash: DUMMY_PASSWORD_HASH,
};

const meRecord: MeRecord = {
  user: {
    id: user.id,
    email: user.email,
    name: user.name,
    locale: "id",
    timezone: "Asia/Jakarta",
    emailVerifiedAt: now,
    deletedAt: null,
  },
  memberships: [
    {
      id: "membership-1",
      organizationId: "org-1",
      organizationName: "Kerjain Aja Dulu",
      organizationSlug: "kerjain-aja-dulu",
      role: "member",
      status: "active",
    },
  ],
};

describe("AuthService login", () => {
  it("issues an access token and a hashed refresh token for valid credentials", async () => {
    const createRefreshToken = vi.fn(async () => undefined);
    const repository = createRepository({
      findUserCredentialsByEmail: async () => verifiedCredentials,
      createRefreshToken,
    });
    const logger = createLogger();
    const accessTokens = createAccessTokens({
      sign: async () => "signed-access-token",
    });
    const service = createService(repository, createMailer().mailer, logger, accessTokens);

    const result = await service.login({
      email: "Member@Example.com",
      password: loginPassword,
    });

    expect(result).toEqual({
      accessToken: "signed-access-token",
      refreshToken: token,
      expiresIn: 900,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        locale: "id",
        timezone: "Asia/Jakarta",
      },
    });
    expect(createRefreshToken).toHaveBeenCalledWith({
      userId: user.id,
      familyId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
    });
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.login.succeeded", userId: user.id }),
      "Auth event",
    );
  });

  it("rejects an invalid password with a generic 401", async () => {
    const createRefreshToken = vi.fn(async () => undefined);
    const repository = createRepository({
      findUserCredentialsByEmail: async () => verifiedCredentials,
      createRefreshToken,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    const error = await service
      .login({ email: user.email, password: "wrong password" })
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    expect(createRefreshToken).not.toHaveBeenCalled();
  });

  it("rejects an unknown email with the same generic 401", async () => {
    const repository = createRepository();
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(
      service.login({ email: "ghost@example.com", password: loginPassword }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
  });

  it("rejects an unverified account with EMAIL_NOT_VERIFIED", async () => {
    const repository = createRepository({
      findUserCredentialsByEmail: async () => ({ ...verifiedCredentials, emailVerifiedAt: null }),
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(
      service.login({ email: user.email, password: loginPassword }),
    ).rejects.toMatchObject({ status: 403, code: "EMAIL_NOT_VERIFIED" });
  });

  it("returns a deletion-pending error for a verified password on a deleted account", async () => {
    const repository = createRepository({
      findUserCredentialsByEmail: async () => ({ ...verifiedCredentials, deletedAt: now }),
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(
      service.login({ email: user.email, password: loginPassword }),
    ).rejects.toMatchObject({ status: 403, code: "ACCOUNT_DELETION_PENDING" });
  });
});

describe("AuthService me", () => {
  it("returns the profile and active memberships for a valid access token", async () => {
    const repository = createRepository({
      findMe: async () => meRecord,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.me("valid-access-token")).resolves.toEqual({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        locale: "id",
        timezone: "Asia/Jakarta",
        emailVerifiedAt: now,
      },
      memberships: meRecord.memberships,
    });
  });

  it("rejects an invalid access token", async () => {
    const service = createService(createRepository(), createMailer().mailer, createLogger());

    await expect(service.me("invalid-access-token")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("rejects a deleted or unverified user", async () => {
    const repository = createRepository({
      findMe: async () => ({
        ...meRecord,
        user: { ...meRecord.user, deletedAt: now },
      }),
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.me("valid-access-token")).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });
});

describe("AuthService refresh", () => {
  it("rotates the refresh token and returns a new access token", async () => {
    const rotateRefreshToken = vi.fn(async () => ({
      status: "rotated" as const,
      userId: user.id,
      familyId: "11111111-1111-4111-8111-111111111111",
    }));
    const repository = createRepository({ rotateRefreshToken });
    const accessTokens = createAccessTokens({
      sign: async () => "rotated-access-token",
    });
    const logger = createLogger();
    const service = createService(
      repository,
      createMailer().mailer,
      logger,
      accessTokens,
      () => "rotated-refresh-token",
    );

    const result = await service.refresh(token);

    expect(result).toEqual({
      accessToken: "rotated-access-token",
      refreshToken: "rotated-refresh-token",
      expiresIn: 900,
    });
    expect(rotateRefreshToken).toHaveBeenCalledWith({
      tokenHash: hashToken(token),
      nextTokenHash: hashToken("rotated-refresh-token"),
      nextExpiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
      now,
    });
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.token.rotated", userId: user.id }),
      "Auth event",
    );
  });

  it("rejects a missing refresh token without touching the repository", async () => {
    const rotateRefreshToken = vi.fn();
    const repository = createRepository({ rotateRefreshToken });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.refresh(undefined)).rejects.toMatchObject({
      status: 401,
      code: "INVALID_REFRESH_TOKEN",
    });
    expect(rotateRefreshToken).not.toHaveBeenCalled();
  });

  it("logs reuse detection and rejects the token", async () => {
    const logger = createLogger();
    const repository = createRepository({
      rotateRefreshToken: async () => ({
        status: "reuse",
        userId: user.id,
        familyId: "11111111-1111-4111-8111-111111111111",
      }),
    });
    const service = createService(repository, createMailer().mailer, logger);

    await expect(service.refresh(token)).rejects.toMatchObject({
      status: 401,
      code: "INVALID_REFRESH_TOKEN",
    });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "auth.token.reuse_detected",
        userId: user.id,
        familyId: "11111111-1111-4111-8111-111111111111",
      }),
      "Auth event",
    );
  });

  it.each(["expired", "revoked", "user_invalid", "not_found"] as const)(
    "rejects a %s refresh token",
    async (status) => {
      const repository = createRepository({
        rotateRefreshToken: async () =>
          status === "not_found"
            ? { status }
            : { status, userId: user.id, familyId: "11111111-1111-4111-8111-111111111111" },
      });
      const logger = createLogger();
      const service = createService(repository, createMailer().mailer, logger);

      await expect(service.refresh(token)).rejects.toMatchObject({
        status: 401,
        code: "INVALID_REFRESH_TOKEN",
      });
      expect(logger.warn).not.toHaveBeenCalledWith(
        expect.objectContaining({ event: "auth.token.reuse_detected" }),
        expect.any(String),
      );
    },
  );
});

describe("AuthService password reset", () => {
  it("responds generically for unknown emails without sending mail", async () => {
    const { mailer, messages } = createMailer();
    const service = createService(createRepository(), mailer, createLogger());

    await expect(service.forgotPassword({ email: "ghost@example.com" })).resolves.toEqual({
      status: "accepted",
    });
    expect(messages).toHaveLength(0);
  });

  it("stores a hashed reset token and emails a 30 minute link", async () => {
    const invalidatePasswordResetTokens = vi.fn(async () => undefined);
    const createPasswordResetToken = vi.fn(async () => undefined);
    const repository = createRepository({
      findAuthUserByEmail: async () => user,
      invalidatePasswordResetTokens,
      createPasswordResetToken,
    });
    const { mailer, messages } = createMailer();
    const logger = createLogger();
    const service = createService(repository, mailer, logger);

    await expect(service.forgotPassword({ email: user.email })).resolves.toEqual({
      status: "accepted",
    });

    expect(invalidatePasswordResetTokens).toHaveBeenCalledWith(user.id, now);
    expect(createPasswordResetToken).toHaveBeenCalledWith({
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
    });
    expect(messages[0]?.text).toContain(`/reset-password?token=${token}`);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.password.reset_requested", userId: user.id }),
      "Auth event",
    );
  });

  it("still responds 202 when the reset email fails", async () => {
    const logger = createLogger();
    const repository = createRepository({
      findAuthUserByEmail: async () => user,
    });
    const mailer: Mailer = {
      send: async () => {
        throw new Error("smtp down");
      },
    };
    const service = createService(repository, mailer, logger);

    await expect(service.forgotPassword({ email: user.email })).resolves.toEqual({
      status: "accepted",
    });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.password.reset_email_failed" }),
      "Password reset email could not be sent",
    );
  });

  function resetTokenRecord(overrides: Record<string, unknown> = {}) {
    return {
      id: "reset-1",
      userId: user.id,
      expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
      usedAt: null,
      user: { deletedAt: null },
      ...overrides,
    };
  }

  it("consumes a valid reset token and revokes all sessions", async () => {
    const consumePasswordResetToken = vi.fn(async () => true);
    const repository = createRepository({
      findPasswordResetToken: async () =>
        resetTokenRecord() as Awaited<ReturnType<AuthRepository["findPasswordResetToken"]>>,
      consumePasswordResetToken,
    });
    const logger = createLogger();
    const service = createService(repository, createMailer().mailer, logger);

    await expect(service.resetPassword({ token, password: loginPassword })).resolves.toEqual({
      status: "password_reset",
    });

    expect(consumePasswordResetToken).toHaveBeenCalledWith(
      "reset-1",
      user.id,
      expect.stringMatching(/^\$argon2id\$/),
      now,
    );
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.password.reset", userId: user.id }),
      "Auth event",
    );
  });

  it.each([
    ["unknown", null],
    ["used", resetTokenRecord({ usedAt: now })],
    ["expired", resetTokenRecord({ expiresAt: new Date(now.getTime() - 1) })],
    ["deleted user", resetTokenRecord({ user: { deletedAt: now } })],
  ])("rejects a %s reset token", async (_label, record) => {
    const consumePasswordResetToken = vi.fn(async () => true);
    const repository = createRepository({
      findPasswordResetToken: async () =>
        record as Awaited<ReturnType<AuthRepository["findPasswordResetToken"]>>,
      consumePasswordResetToken,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.resetPassword({ token, password: loginPassword })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_RESET_TOKEN",
    });
    expect(consumePasswordResetToken).not.toHaveBeenCalled();
  });

  it("rejects the token when a concurrent request consumed it", async () => {
    const repository = createRepository({
      findPasswordResetToken: async () =>
        resetTokenRecord() as Awaited<ReturnType<AuthRepository["findPasswordResetToken"]>>,
      consumePasswordResetToken: async () => false,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.resetPassword({ token, password: loginPassword })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_RESET_TOKEN",
    });
  });
});

describe("AuthService change password", () => {
  function passwordUser(overrides: Record<string, unknown> = {}) {
    return {
      id: user.id,
      passwordHash: DUMMY_PASSWORD_HASH,
      deletedAt: null,
      emailVerifiedAt: now,
      ...overrides,
    };
  }

  it("updates the password hash and revokes sessions when the current password matches", async () => {
    const updatePasswordAndRevokeSessions = vi.fn(async () => undefined);
    const repository = createRepository({
      findUserPasswordById: async () =>
        passwordUser() as Awaited<ReturnType<AuthRepository["findUserPasswordById"]>>,
      updatePasswordAndRevokeSessions,
    });
    const logger = createLogger();
    const service = createService(repository, createMailer().mailer, logger);

    await expect(
      service.changePassword("valid-access-token", {
        currentPassword: loginPassword,
        newPassword: "a new correct horse battery",
      }),
    ).resolves.toEqual({ status: "password_changed" });

    expect(updatePasswordAndRevokeSessions).toHaveBeenCalledWith(
      user.id,
      expect.stringMatching(/^\$argon2id\$/),
      now,
    );
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.password.changed", userId: user.id }),
      "Auth event",
    );
  });

  it("rejects an invalid access token", async () => {
    const service = createService(createRepository(), createMailer().mailer, createLogger());

    await expect(
      service.changePassword("invalid-access-token", {
        currentPassword: loginPassword,
        newPassword: "a new correct horse battery",
      }),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("rejects a wrong current password without updating", async () => {
    const updatePasswordAndRevokeSessions = vi.fn(async () => undefined);
    const repository = createRepository({
      findUserPasswordById: async () =>
        passwordUser() as Awaited<ReturnType<AuthRepository["findUserPasswordById"]>>,
      updatePasswordAndRevokeSessions,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(
      service.changePassword("valid-access-token", {
        currentPassword: "wrong password",
        newPassword: "a new correct horse battery",
      }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURRENT_PASSWORD" });
    expect(updatePasswordAndRevokeSessions).not.toHaveBeenCalled();
  });

  it("rejects accounts without a password", async () => {
    const repository = createRepository({
      findUserPasswordById: async () =>
        passwordUser({ passwordHash: null }) as Awaited<
          ReturnType<AuthRepository["findUserPasswordById"]>
        >,
    });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(
      service.changePassword("valid-access-token", {
        currentPassword: loginPassword,
        newPassword: "a new correct horse battery",
      }),
    ).rejects.toMatchObject({ status: 400, code: "PASSWORD_NOT_SET" });
  });
});

describe("AuthService logout", () => {
  it("revokes the refresh token family", async () => {
    const revokeRefreshTokenFamily = vi.fn(async () => undefined);
    const repository = createRepository({
      findRefreshToken: async () => ({
        id: "refresh-1",
        userId: user.id,
        familyId: "11111111-1111-4111-8111-111111111111",
        expiresAt: new Date(now.getTime() + 1000),
        revokedAt: null,
      }),
      revokeRefreshTokenFamily,
    });
    const logger = createLogger();
    const service = createService(repository, createMailer().mailer, logger);

    await service.logout(token);

    expect(revokeRefreshTokenFamily).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      now,
    );
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.logout", userId: user.id }),
      "Auth event",
    );
  });

  it("does nothing without a refresh token", async () => {
    const findRefreshToken = vi.fn();
    const repository = createRepository({ findRefreshToken });
    const service = createService(repository, createMailer().mailer, createLogger());

    await expect(service.logout(undefined)).resolves.toBeUndefined();
    expect(findRefreshToken).not.toHaveBeenCalled();
  });
});

function createOAuthClients(profileOverrides: Partial<OAuthProfile> = {}): OAuthClients {
  return {
    google: {
      createAuthorizationUrl: () => "https://accounts.google.com/o/oauth2/v2/auth",
      exchangeCode: async () => ({
        providerAccountId: "google-1",
        email: user.email,
        emailVerified: true,
        name: "OAuth Member",
        ...profileOverrides,
      }),
    },
  };
}

const oauthInput = {
  code: "oauth-code",
  codeVerifier: "oauth-verifier",
  redirectUri: "http://localhost:4000/api/v1/auth/oauth/google/callback",
};

describe("AuthService OAuth", () => {
  it("rejects an unconfigured provider", async () => {
    const service = createService(createRepository(), createMailer().mailer, createLogger());

    await expect(service.oauthCallback("google", oauthInput)).rejects.toMatchObject({
      status: 404,
      code: "OAUTH_NOT_CONFIGURED",
    });
  });

  it("creates a verified user in an allowed domain and issues a session", async () => {
    const createOAuthUser = vi.fn(async () => user);
    const repository = createRepository({
      findOrganizationByEmailDomain: async () => allowedOrganization,
      createOAuthUser,
    });
    const logger = createLogger();
    const service = createService(
      repository,
      createMailer().mailer,
      logger,
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    const result = await service.oauthCallback("google", oauthInput);

    expect(result).toEqual({
      accessToken: `access-${user.id}`,
      refreshToken: token,
      expiresIn: 900,
      linked: false,
    });
    expect(createOAuthUser).toHaveBeenCalledWith({
      email: user.email,
      name: "OAuth Member",
      provider: "google",
      providerAccountId: "google-1",
      organizationId: allowedOrganization.id,
      role: allowedOrganization.defaultRole,
      verifiedAt: now,
    });
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.oauth.login", provider: "google", userId: user.id }),
      "Auth event",
    );
  });

  it("logs in an already linked account without creating a user", async () => {
    const createOAuthUser = vi.fn();
    const repository = createRepository({
      findOAuthAccount: async () => ({ userId: user.id }),
      findAuthUserById: async () => ({ ...user, emailVerifiedAt: now }),
      listMembershipStatuses: async () => ["active"],
      createOAuthUser,
    });
    const service = createService(
      repository,
      createMailer().mailer,
      createLogger(),
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    await expect(service.oauthCallback("google", oauthInput)).resolves.toMatchObject({
      linked: false,
    });
    expect(createOAuthUser).not.toHaveBeenCalled();
  });

  it("links an existing account with the same verified email and activates invitations", async () => {
    const linkOAuthAccount = vi.fn(async () => undefined);
    const activateMemberships = vi.fn(async () => undefined);
    const markUserEmailVerified = vi.fn(async () => undefined);
    const repository = createRepository({
      findAuthUserByEmail: async () => user,
      listMembershipStatuses: async () => ["invited"],
      linkOAuthAccount,
      activateMemberships,
      markUserEmailVerified,
    });
    const logger = createLogger();
    const service = createService(
      repository,
      createMailer().mailer,
      logger,
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    await expect(service.oauthCallback("google", oauthInput)).resolves.toMatchObject({
      linked: true,
    });

    expect(activateMemberships).toHaveBeenCalledWith(user.id);
    expect(markUserEmailVerified).toHaveBeenCalledWith(user.id, now);
    expect(linkOAuthAccount).toHaveBeenCalledWith(user.id, "google", "google-1");
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "auth.oauth.linked", provider: "google", userId: user.id }),
      "Auth event",
    );
  });

  it("creates a membership for an existing user with no membership in an allowed domain", async () => {
    const ensureOAuthMembership = vi.fn(async () => undefined);
    const repository = createRepository({
      findAuthUserByEmail: async () => ({ ...user, emailVerifiedAt: now }),
      listMembershipStatuses: async () => [],
      findOrganizationByEmailDomain: async () => allowedOrganization,
      ensureOAuthMembership,
    });
    const service = createService(
      repository,
      createMailer().mailer,
      createLogger(),
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    await expect(service.oauthCallback("google", oauthInput)).resolves.toMatchObject({
      linked: true,
    });
    expect(ensureOAuthMembership).toHaveBeenCalledWith(
      user.id,
      allowedOrganization.id,
      allowedOrganization.defaultRole,
    );
  });

  it("rejects a new user outside the domain allowlist", async () => {
    const createOAuthUser = vi.fn();
    const repository = createRepository({ createOAuthUser });
    const service = createService(
      repository,
      createMailer().mailer,
      createLogger(),
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    const error = await service
      .oauthCallback("google", oauthInput)
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(OAuthFlowError);
    expect(error).toMatchObject({ code: "domain_not_allowed" });
    expect(createOAuthUser).not.toHaveBeenCalled();
  });

  it("rejects an unverified provider email", async () => {
    const service = createService(
      createRepository(),
      createMailer().mailer,
      createLogger(),
      createAccessTokens(),
      () => token,
      createOAuthClients({ emailVerified: false }),
    );

    await expect(service.oauthCallback("google", oauthInput)).rejects.toMatchObject({
      code: "email_not_verified",
    });
  });

  it("rejects a suspended membership", async () => {
    const linkOAuthAccount = vi.fn();
    const repository = createRepository({
      findAuthUserByEmail: async () => user,
      listMembershipStatuses: async () => ["suspended"],
      linkOAuthAccount,
    });
    const service = createService(
      repository,
      createMailer().mailer,
      createLogger(),
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    await expect(service.oauthCallback("google", oauthInput)).rejects.toMatchObject({
      code: "membership_suspended",
    });
    expect(linkOAuthAccount).not.toHaveBeenCalled();
  });

  it("rejects a deleted existing account", async () => {
    const repository = createRepository({
      findAuthUserByEmail: async () => ({ ...user, deletedAt: now }),
    });
    const service = createService(
      repository,
      createMailer().mailer,
      createLogger(),
      createAccessTokens(),
      () => token,
      createOAuthClients(),
    );

    await expect(service.oauthCallback("google", oauthInput)).rejects.toMatchObject({
      code: "account_disabled",
    });
  });
});
