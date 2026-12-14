import { randomUUID } from "node:crypto";

import { AppError } from "../../lib/app-error.js";
import {
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
} from "../../lib/contracts/auth.js";

import { buildPasswordResetEmail, buildVerificationEmail } from "./auth.emails.js";
import { normalizeEmail } from "./auth.repository.js";
import { hashToken, createOpaqueToken } from "./auth.tokens.js";
import { hashPassword, verifyPassword, DUMMY_PASSWORD_HASH } from "./password.service.js";

import type {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  ResendVerificationRequest,
  ResetPasswordRequest,
  VerifyEmailRequest,
} from "../../lib/contracts/auth.js";
import type { Mailer } from "../../lib/mailer.js";
import type { AccessTokenService } from "./auth.jwt.js";
import type { OAuthClients, OAuthProviderName } from "./auth.oauth.js";
import type { AuthRepository, MembershipSummaryRecord } from "./auth.repository.js";
import type { Logger } from "pino";

export type OAuthFlowErrorCode =
  | "email_not_verified"
  | "domain_not_allowed"
  | "account_disabled"
  | "membership_suspended"
  | "account_conflict"
  | "oauth_failed";

export class OAuthFlowError extends Error {
  readonly code: OAuthFlowErrorCode;

  constructor(code: OAuthFlowErrorCode, message: string) {
    super(message);
    this.name = "OAuthFlowError";
    this.code = code;
  }
}

export interface AuthServiceDeps {
  repository: AuthRepository;
  mailer: Mailer;
  logger: Pick<Logger, "info" | "warn">;
  appUrl: string;
  accessTokens: AccessTokenService;
  oauthClients?: OAuthClients;
  twoFactor?: TwoFactorGate;
  sso?: SsoGate;
  refreshTokenTtlMs?: number;
  now?: () => Date;
  generateToken?: () => string;
}

export interface RegisterResult {
  status: "pending_verification";
}

export interface VerifyEmailResult {
  status: "verified";
}

export interface ResendVerificationResult {
  status: "sent";
}

export interface LoginUser {
  id: string;
  email: string;
  name: string | null;
  locale: string;
  timezone: string;
}

export interface AuthenticatedLoginResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: LoginUser;
}

export interface TwoFactorRequiredResult {
  twoFactorRequired: true;
  challengeToken: string;
  expiresAt: string;
}

export type LoginResult = AuthenticatedLoginResult | TwoFactorRequiredResult;

export interface TwoFactorGate {
  isEnabled(userId: string): Promise<boolean>;
  createChallenge(userId: string): Promise<{ challengeToken: string; expiresAt: Date }>;
}

export interface SsoEnforcedMembershipView {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: string;
}

export interface SsoPasswordDecisionView {
  action: "allow" | "break_glass";
  membership?: SsoEnforcedMembershipView;
}

export interface SsoGate {
  evaluatePasswordLogin(userId: string): Promise<SsoPasswordDecisionView>;
  assertOAuthAllowed(userId: string): Promise<void>;
  recordBreakGlass(input: {
    userId: string;
    membership: SsoEnforcedMembershipView;
    ip?: string | null;
    userAgent?: string | null;
  }): Promise<void>;
}

export interface MeUser extends LoginUser {
  emailVerifiedAt: Date | null;
}

export interface MeResult {
  user: MeUser;
  memberships: MembershipSummaryRecord[];
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface ForgotPasswordResult {
  status: "accepted";
}

export interface ResetPasswordResult {
  status: "password_reset";
}

export interface ChangePasswordResult {
  status: "password_changed";
}

export interface OAuthCallbackInput {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}

export interface OAuthCallbackResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  linked: boolean;
}

export interface LoginRequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

export interface AuthService {
  register(input: RegisterRequest): Promise<RegisterResult>;
  verifyEmail(input: VerifyEmailRequest): Promise<VerifyEmailResult>;
  resendVerification(input: ResendVerificationRequest): Promise<ResendVerificationResult>;
  login(input: LoginRequest, meta?: LoginRequestMeta): Promise<LoginResult>;
  issueSessionForUser(userId: string): Promise<AuthenticatedLoginResult>;
  completeTwoFactorLogin(userId: string): Promise<AuthenticatedLoginResult>;
  me(accessToken: string): Promise<MeResult>;
  refresh(refreshToken: string | undefined): Promise<RefreshResult>;
  logout(refreshToken: string | undefined): Promise<void>;
  forgotPassword(input: ForgotPasswordRequest): Promise<ForgotPasswordResult>;
  resetPassword(input: ResetPasswordRequest): Promise<ResetPasswordResult>;
  changePassword(accessToken: string, input: ChangePasswordRequest): Promise<ChangePasswordResult>;
  oauthCallback(
    provider: OAuthProviderName,
    input: OAuthCallbackInput,
  ): Promise<OAuthCallbackResult>;
}

function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1);
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

const invalidTokenError = () =>
  new AppError(400, "Bad Request", "The verification link is invalid or has expired.", {
    code: "INVALID_VERIFICATION_TOKEN",
  });

const unauthenticatedError = () =>
  new AppError(401, "Unauthorized", "Authentication is required.", {
    code: "UNAUTHENTICATED",
  });

const invalidRefreshTokenError = () =>
  new AppError(401, "Unauthorized", "The refresh token is invalid or expired.", {
    code: "INVALID_REFRESH_TOKEN",
  });

const invalidResetTokenError = () =>
  new AppError(400, "Bad Request", "The password reset link is invalid or has expired.", {
    code: "INVALID_RESET_TOKEN",
  });

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const { repository, mailer, logger, appUrl, accessTokens } = deps;
  const oauthClients = deps.oauthClients ?? {};
  const now = deps.now ?? (() => new Date());
  const generateToken = deps.generateToken ?? createOpaqueToken;
  const refreshTokenTtlMs = deps.refreshTokenTtlMs ?? REFRESH_TOKEN_TTL_MS;
  const baseUrl = appUrl.replace(/\/+$/, "");

  async function issueSession(
    userId: string,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    const issuedAt = now();
    const refreshToken = generateToken();
    const accessToken = await accessTokens.sign(userId);

    await repository.createRefreshToken({
      userId,
      familyId: randomUUID(),
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(issuedAt.getTime() + refreshTokenTtlMs),
    });

    return { accessToken, refreshToken, expiresIn: accessTokens.ttlSeconds };
  }

  async function issueSessionForVerifiedUser(
    userId: string,
    method: "2fa" | "sso",
  ): Promise<AuthenticatedLoginResult> {
    const record = await repository.findMe(userId);

    if (!record || record.user.deletedAt !== null || record.user.emailVerifiedAt === null) {
      throw unauthenticatedError();
    }

    const session = await issueSession(record.user.id);

    logger.info({ event: "auth.login.succeeded", userId: record.user.id, method }, "Auth event");

    return {
      ...session,
      user: {
        id: record.user.id,
        email: record.user.email,
        name: record.user.name,
        locale: record.user.locale,
        timezone: record.user.timezone,
      },
    };
  }

  async function recordBreakGlass(
    userId: string,
    membership: SsoEnforcedMembershipView,
    meta?: LoginRequestMeta,
  ): Promise<void> {
    try {
      await deps.sso?.recordBreakGlass({
        userId,
        membership,
        ip: meta?.ip ?? null,
        userAgent: meta?.userAgent ?? null,
      });
    } catch (error) {
      logger.warn(
        {
          event: "auth.sso.break_glass_audit_failed",
          userId,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "Break-glass audit could not be written",
      );
    }
  }

  async function sendVerificationEmail(input: {
    to: string;
    name?: string | undefined;
    token: string;
  }): Promise<void> {
    await mailer.send(
      buildVerificationEmail({
        to: input.to,
        name: input.name,
        url: `${baseUrl}/verify-email?token=${encodeURIComponent(input.token)}`,
      }),
    );
  }

  return {
    async register(input: RegisterRequest): Promise<RegisterResult> {
      const email = normalizeEmail(input.email);
      const organization = await repository.findOrganizationByEmailDomain(emailDomain(email));

      if (!organization) {
        throw new AppError(403, "Forbidden", "This email domain is not allowed to register.", {
          code: "EMAIL_DOMAIN_NOT_ALLOWED",
        });
      }

      if (await repository.findAuthUserByEmail(email)) {
        throw new AppError(409, "Conflict", "An account with this email already exists.", {
          code: "EMAIL_ALREADY_REGISTERED",
        });
      }

      const passwordHash = await hashPassword(input.password);
      const token = generateToken();
      const createdAt = now();

      let user;

      try {
        user = await repository.createPendingRegistration({
          email,
          name: input.name,
          passwordHash,
          organizationId: organization.id,
          role: organization.defaultRole,
          tokenHash: hashToken(token),
          tokenExpiresAt: new Date(createdAt.getTime() + EMAIL_VERIFICATION_TTL_MS),
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(409, "Conflict", "An account with this email already exists.", {
            code: "EMAIL_ALREADY_REGISTERED",
          });
        }

        throw error;
      }

      try {
        await sendVerificationEmail({ to: email, name: input.name, token });
      } catch (error) {
        logger.warn(
          {
            event: "auth.registration.email_failed",
            userId: user.id,
            errorName: error instanceof Error ? error.name : "UnknownError",
          },
          "Verification email could not be sent",
        );

        await repository.deleteUserById(user.id).catch((cleanupError: unknown) => {
          logger.warn(
            {
              event: "auth.registration.rollback_failed",
              userId: user.id,
              errorName: cleanupError instanceof Error ? cleanupError.name : "UnknownError",
            },
            "Could not roll back registration",
          );
        });

        throw new AppError(
          502,
          "Bad Gateway",
          "The verification email could not be sent. Try again.",
          { code: "EMAIL_DELIVERY_FAILED" },
        );
      }

      logger.info(
        {
          event: "auth.registration.requested",
          userId: user.id,
          organizationId: organization.id,
        },
        "Auth event",
      );

      return { status: "pending_verification" };
    },

    async verifyEmail(input: VerifyEmailRequest): Promise<VerifyEmailResult> {
      const record = await repository.findVerificationToken(hashToken(input.token));
      const verifiedAt = now();

      if (
        !record ||
        record.usedAt !== null ||
        record.expiresAt.getTime() <= verifiedAt.getTime() ||
        record.user.deletedAt !== null
      ) {
        throw invalidTokenError();
      }

      const consumed = await repository.consumeVerificationToken(
        record.id,
        record.userId,
        verifiedAt,
      );

      if (!consumed) {
        throw invalidTokenError();
      }

      logger.info({ event: "auth.email.verified", userId: record.userId }, "Auth event");

      return { status: "verified" };
    },

    async resendVerification(input: ResendVerificationRequest): Promise<ResendVerificationResult> {
      const email = normalizeEmail(input.email);
      const user = await repository.findAuthUserByEmail(email);

      if (!user || user.deletedAt !== null || user.emailVerifiedAt !== null) {
        return { status: "sent" };
      }

      const sentAt = now();
      const token = generateToken();

      await repository.invalidateVerificationTokens(user.id, sentAt);
      await repository.createVerificationToken({
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(sentAt.getTime() + EMAIL_VERIFICATION_TTL_MS),
      });

      try {
        await sendVerificationEmail({ to: user.email, name: user.name ?? undefined, token });
      } catch (error) {
        logger.warn(
          {
            event: "auth.verification.resend_failed",
            userId: user.id,
            errorName: error instanceof Error ? error.name : "UnknownError",
          },
          "Verification email could not be sent",
        );
      }

      logger.info({ event: "auth.verification.resent", userId: user.id }, "Auth event");

      return { status: "sent" };
    },

    async login(input: LoginRequest, meta?: LoginRequestMeta): Promise<LoginResult> {
      const email = normalizeEmail(input.email);
      const user = await repository.findUserCredentialsByEmail(email);
      const passwordHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
      const passwordMatches = await verifyPassword(passwordHash, input.password);

      if (!user || user.passwordHash === null || !passwordMatches) {
        logger.info({ event: "auth.login.failed", reason: "invalid_credentials" }, "Auth event");

        throw new AppError(401, "Unauthorized", "Invalid email or password.", {
          code: "INVALID_CREDENTIALS",
        });
      }

      if (user.deletedAt !== null) {
        logger.info(
          { event: "auth.login.failed", reason: "account_deletion_pending", userId: user.id },
          "Auth event",
        );

        throw new AppError(
          403,
          "Forbidden",
          "This account is pending deletion. You can cancel the deletion within the grace period.",
          { code: "ACCOUNT_DELETION_PENDING" },
        );
      }

      if (user.emailVerifiedAt === null) {
        logger.info(
          { event: "auth.login.failed", reason: "email_unverified", userId: user.id },
          "Auth event",
        );

        throw new AppError(403, "Forbidden", "Verify your email before signing in.", {
          code: "EMAIL_NOT_VERIFIED",
        });
      }

      const ssoDecision = deps.sso
        ? await deps.sso.evaluatePasswordLogin(user.id)
        : ({ action: "allow" } as const);
      const twoFactorEnabled = deps.twoFactor ? await deps.twoFactor.isEnabled(user.id) : false;

      if (ssoDecision.action === "break_glass" && !twoFactorEnabled) {
        throw new AppError(
          403,
          "Forbidden",
          "Enable two-factor authentication before using break-glass access.",
          { code: "SSO_BREAK_GLASS_2FA_REQUIRED" },
        );
      }

      if (twoFactorEnabled && deps.twoFactor) {
        const challenge = await deps.twoFactor.createChallenge(user.id);

        logger.info({ event: "auth.login.two_factor_required", userId: user.id }, "Auth event");

        if (ssoDecision.action === "break_glass" && ssoDecision.membership) {
          await recordBreakGlass(user.id, ssoDecision.membership, meta);
        }

        return {
          twoFactorRequired: true,
          challengeToken: challenge.challengeToken,
          expiresAt: challenge.expiresAt.toISOString(),
        };
      }

      if (ssoDecision.action === "break_glass" && ssoDecision.membership) {
        await recordBreakGlass(user.id, ssoDecision.membership, meta);
      }

      const session = await issueSession(user.id);

      logger.info({ event: "auth.login.succeeded", userId: user.id }, "Auth event");

      return {
        ...session,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          locale: user.locale,
          timezone: user.timezone,
        },
      };
    },

    async issueSessionForUser(userId: string): Promise<AuthenticatedLoginResult> {
      return issueSessionForVerifiedUser(userId, "sso");
    },

    async completeTwoFactorLogin(userId) {
      return issueSessionForVerifiedUser(userId, "2fa");
    },

    async me(accessToken: string): Promise<MeResult> {
      const userId = await accessTokens.verify(accessToken);

      if (!userId) {
        throw unauthenticatedError();
      }

      const record = await repository.findMe(userId);

      if (!record || record.user.deletedAt !== null || record.user.emailVerifiedAt === null) {
        throw unauthenticatedError();
      }

      return {
        user: {
          id: record.user.id,
          email: record.user.email,
          name: record.user.name,
          locale: record.user.locale,
          timezone: record.user.timezone,
          emailVerifiedAt: record.user.emailVerifiedAt,
        },
        memberships: record.memberships,
      };
    },

    async refresh(refreshToken: string | undefined): Promise<RefreshResult> {
      if (!refreshToken) {
        throw invalidRefreshTokenError();
      }

      const issuedAt = now();
      const nextRefreshToken = generateToken();
      const result = await repository.rotateRefreshToken({
        tokenHash: hashToken(refreshToken),
        nextTokenHash: hashToken(nextRefreshToken),
        nextExpiresAt: new Date(issuedAt.getTime() + refreshTokenTtlMs),
        now: issuedAt,
      });

      if (result.status !== "rotated") {
        if (result.status === "reuse") {
          logger.warn(
            {
              event: "auth.token.reuse_detected",
              userId: result.userId,
              familyId: result.familyId,
            },
            "Auth event",
          );
        }

        throw invalidRefreshTokenError();
      }

      const accessToken = await accessTokens.sign(result.userId);

      logger.info({ event: "auth.token.rotated", userId: result.userId }, "Auth event");

      return {
        accessToken,
        refreshToken: nextRefreshToken,
        expiresIn: accessTokens.ttlSeconds,
      };
    },

    async logout(refreshToken: string | undefined): Promise<void> {
      if (!refreshToken) {
        return;
      }

      const record = await repository.findRefreshToken(hashToken(refreshToken));

      if (!record) {
        return;
      }

      await repository.revokeRefreshTokenFamily(record.familyId, now());

      logger.info({ event: "auth.logout", userId: record.userId }, "Auth event");
    },

    async forgotPassword(input: ForgotPasswordRequest): Promise<ForgotPasswordResult> {
      const email = normalizeEmail(input.email);
      const user = await repository.findAuthUserByEmail(email);

      if (!user || user.deletedAt !== null) {
        return { status: "accepted" };
      }

      const requestedAt = now();
      const token = generateToken();

      await repository.invalidatePasswordResetTokens(user.id, requestedAt);
      await repository.createPasswordResetToken({
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(requestedAt.getTime() + PASSWORD_RESET_TTL_MS),
      });

      try {
        await mailer.send(
          buildPasswordResetEmail({
            to: user.email,
            name: user.name ?? undefined,
            url: `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`,
          }),
        );
      } catch (error) {
        logger.warn(
          {
            event: "auth.password.reset_email_failed",
            userId: user.id,
            errorName: error instanceof Error ? error.name : "UnknownError",
          },
          "Password reset email could not be sent",
        );
      }

      logger.info({ event: "auth.password.reset_requested", userId: user.id }, "Auth event");

      return { status: "accepted" };
    },

    async resetPassword(input: ResetPasswordRequest): Promise<ResetPasswordResult> {
      const record = await repository.findPasswordResetToken(hashToken(input.token));
      const resetAt = now();

      if (
        !record ||
        record.usedAt !== null ||
        record.expiresAt.getTime() <= resetAt.getTime() ||
        record.user.deletedAt !== null
      ) {
        throw invalidResetTokenError();
      }

      const passwordHash = await hashPassword(input.password);
      const consumed = await repository.consumePasswordResetToken(
        record.id,
        record.userId,
        passwordHash,
        resetAt,
      );

      if (!consumed) {
        throw invalidResetTokenError();
      }

      logger.info({ event: "auth.password.reset", userId: record.userId }, "Auth event");

      return { status: "password_reset" };
    },

    async changePassword(
      accessToken: string,
      input: ChangePasswordRequest,
    ): Promise<ChangePasswordResult> {
      const userId = await accessTokens.verify(accessToken);

      if (!userId) {
        throw unauthenticatedError();
      }

      const user = await repository.findUserPasswordById(userId);

      if (!user || user.deletedAt !== null || user.emailVerifiedAt === null) {
        throw unauthenticatedError();
      }

      if (user.passwordHash === null) {
        throw new AppError(
          400,
          "Bad Request",
          "This account does not use a password. Use the password reset flow to set one.",
          { code: "PASSWORD_NOT_SET" },
        );
      }

      if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
        throw new AppError(400, "Bad Request", "The current password is incorrect.", {
          code: "INVALID_CURRENT_PASSWORD",
        });
      }

      const passwordHash = await hashPassword(input.newPassword);

      await repository.updatePasswordAndRevokeSessions(user.id, passwordHash, now());

      logger.info({ event: "auth.password.changed", userId: user.id }, "Auth event");

      return { status: "password_changed" };
    },

    async oauthCallback(
      provider: OAuthProviderName,
      input: OAuthCallbackInput,
    ): Promise<OAuthCallbackResult> {
      const client = oauthClients[provider];

      if (!client) {
        throw new AppError(404, "Not Found", "This OAuth provider is not configured.", {
          code: "OAUTH_NOT_CONFIGURED",
        });
      }

      const profile = await client.exchangeCode(input);

      if (!profile.providerAccountId || !profile.email) {
        throw new OAuthFlowError("oauth_failed", "The OAuth provider returned an invalid profile.");
      }

      if (!profile.emailVerified) {
        throw new OAuthFlowError(
          "email_not_verified",
          "The provider did not return a verified email address.",
        );
      }

      const email = normalizeEmail(profile.email);
      const verifiedAt = now();

      async function ensureAccess(userId: string): Promise<void> {
        const statuses = await repository.listMembershipStatuses(userId);

        if (statuses.includes("active")) {
          return;
        }

        if (statuses.includes("invited")) {
          await repository.activateMemberships(userId);

          return;
        }

        if (statuses.includes("suspended")) {
          throw new OAuthFlowError("membership_suspended", "This membership is suspended.");
        }

        const organization = await repository.findOrganizationByEmailDomain(emailDomain(email));

        if (!organization) {
          throw new OAuthFlowError("domain_not_allowed", "This email domain is not allowed.");
        }

        await repository.ensureOAuthMembership(userId, organization.id, organization.defaultRole);
      }

      const account = await repository.findOAuthAccount(provider, profile.providerAccountId);

      if (account) {
        const user = await repository.findAuthUserById(account.userId);

        if (!user || user.deletedAt !== null) {
          throw new OAuthFlowError("account_disabled", "This account is disabled.");
        }

        if (user.emailVerifiedAt === null) {
          await repository.markUserEmailVerified(user.id, verifiedAt);
        }

        await ensureAccess(user.id);
        await deps.sso?.assertOAuthAllowed(user.id);

        const session = await issueSession(user.id);

        logger.info({ event: "auth.oauth.login", provider, userId: user.id }, "Auth event");

        return { ...session, linked: false };
      }

      const existing = await repository.findAuthUserByEmail(email);

      if (existing) {
        if (existing.deletedAt !== null) {
          throw new OAuthFlowError("account_disabled", "This account is disabled.");
        }

        await ensureAccess(existing.id);
        await deps.sso?.assertOAuthAllowed(existing.id);

        if (existing.emailVerifiedAt === null) {
          await repository.markUserEmailVerified(existing.id, verifiedAt);
        }

        await repository.linkOAuthAccount(existing.id, provider, profile.providerAccountId);

        logger.info({ event: "auth.oauth.linked", provider, userId: existing.id }, "Auth event");

        const session = await issueSession(existing.id);

        logger.info({ event: "auth.oauth.login", provider, userId: existing.id }, "Auth event");

        return { ...session, linked: true };
      }

      const organization = await repository.findOrganizationByEmailDomain(emailDomain(email));

      if (!organization) {
        throw new OAuthFlowError("domain_not_allowed", "This email domain is not allowed.");
      }

      let user;

      try {
        user = await repository.createOAuthUser({
          email,
          name: profile.name,
          provider,
          providerAccountId: profile.providerAccountId,
          organizationId: organization.id,
          role: organization.defaultRole,
          verifiedAt,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new OAuthFlowError(
            "account_conflict",
            "This account could not be linked automatically.",
          );
        }

        throw error;
      }

      await deps.sso?.assertOAuthAllowed(user.id);

      const session = await issueSession(user.id);

      logger.info({ event: "auth.oauth.login", provider, userId: user.id }, "Auth event");

      return { ...session, linked: false };
    },
  };
}
