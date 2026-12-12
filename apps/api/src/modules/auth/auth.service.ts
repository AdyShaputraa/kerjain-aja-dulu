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
import type { AuthRepository, MembershipSummaryRecord } from "./auth.repository.js";
import type { Logger } from "pino";

export interface AuthServiceDeps {
  repository: AuthRepository;
  mailer: Mailer;
  logger: Pick<Logger, "info" | "warn">;
  appUrl: string;
  accessTokens: AccessTokenService;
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

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: LoginUser;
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

export interface AuthService {
  register(input: RegisterRequest): Promise<RegisterResult>;
  verifyEmail(input: VerifyEmailRequest): Promise<VerifyEmailResult>;
  resendVerification(input: ResendVerificationRequest): Promise<ResendVerificationResult>;
  login(input: LoginRequest): Promise<LoginResult>;
  me(accessToken: string): Promise<MeResult>;
  refresh(refreshToken: string | undefined): Promise<RefreshResult>;
  logout(refreshToken: string | undefined): Promise<void>;
  forgotPassword(input: ForgotPasswordRequest): Promise<ForgotPasswordResult>;
  resetPassword(input: ResetPasswordRequest): Promise<ResetPasswordResult>;
  changePassword(accessToken: string, input: ChangePasswordRequest): Promise<ChangePasswordResult>;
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
  const now = deps.now ?? (() => new Date());
  const generateToken = deps.generateToken ?? createOpaqueToken;
  const refreshTokenTtlMs = deps.refreshTokenTtlMs ?? REFRESH_TOKEN_TTL_MS;
  const baseUrl = appUrl.replace(/\/+$/, "");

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

    async login(input: LoginRequest): Promise<LoginResult> {
      const email = normalizeEmail(input.email);
      const user = await repository.findUserCredentialsByEmail(email);
      const passwordHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
      const passwordMatches = await verifyPassword(passwordHash, input.password);

      if (!user || user.passwordHash === null || user.deletedAt !== null || !passwordMatches) {
        logger.info({ event: "auth.login.failed", reason: "invalid_credentials" }, "Auth event");

        throw new AppError(401, "Unauthorized", "Invalid email or password.", {
          code: "INVALID_CREDENTIALS",
        });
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

      const issuedAt = now();
      const refreshToken = generateToken();
      const accessToken = await accessTokens.sign(user.id);

      await repository.createRefreshToken({
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(issuedAt.getTime() + refreshTokenTtlMs),
      });

      logger.info({ event: "auth.login.succeeded", userId: user.id }, "Auth event");

      return {
        accessToken,
        refreshToken,
        expiresIn: accessTokens.ttlSeconds,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          locale: user.locale,
          timezone: user.timezone,
        },
      };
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
  };
}
