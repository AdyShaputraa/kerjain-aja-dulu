import { AppError } from "../../lib/app-error.js";
import {
  RECOVERY_CODE_COUNT,
  TOTP_CHALLENGE_MAX_ATTEMPTS,
  TOTP_CHALLENGE_TTL_MS,
} from "../../lib/contracts/two-factor.js";
import { verifyPassword } from "../../lib/password.js";
import { createOpaqueToken, hashToken } from "../../lib/tokens.js";
import {
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  totpQrDataUrl,
  totpUri,
  verifyTotp,
} from "../../lib/totp.js";

import type {
  TwoFactorChallengeRequest,
  TwoFactorDisableRequest,
  TwoFactorVerifyRequest,
} from "../../lib/contracts/two-factor.js";
import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { SecretBox } from "../../lib/secret-box.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type { TwoFactorServiceRepository } from "./two-factor.repository.js";
import type { Logger } from "pino";

export interface TwoFactorEnrollment {
  secret: string;
  otpauthUri: string;
  qrDataUrl: string | null;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
}

export interface TwoFactorChallenge {
  challengeToken: string;
  expiresAt: Date;
}

export interface TwoFactorChallengeResult {
  userId: string;
  method: "totp" | "recovery_code";
}

export interface TwoFactorGate {
  isEnabled(userId: string): Promise<boolean>;
  createChallenge(userId: string): Promise<TwoFactorChallenge>;
}

export interface TwoFactorServiceDeps {
  repository: TwoFactorServiceRepository;
  secretBox: SecretBox;
  events?: DomainEventPublisher;
  audit?: AuditWriter;
  issuer?: string;
  now?: () => Date;
  logger?: Pick<Logger, "info" | "warn">;
}

export interface TwoFactorService extends TwoFactorGate {
  enroll(context: AuthContext): Promise<TwoFactorEnrollment>;
  verify(context: AuthContext, input: TwoFactorVerifyRequest): Promise<string[]>;
  disable(context: AuthContext, input: TwoFactorDisableRequest): Promise<void>;
  regenerateRecoveryCodes(context: AuthContext, input: TwoFactorVerifyRequest): Promise<string[]>;
  status(userId: string): Promise<TwoFactorStatus>;
  verifyChallenge(input: TwoFactorChallengeRequest): Promise<TwoFactorChallengeResult>;
}

const invalidCode = (): AppError =>
  new AppError(400, "Validation Error", "The two-factor code is invalid.", {
    code: "INVALID_TWO_FACTOR_CODE",
    errors: [{ path: "code", message: "Enter the current 6 digit code." }],
  });

export function createTwoFactorService(deps: TwoFactorServiceDeps): TwoFactorService {
  const now = deps.now ?? (() => new Date());
  const issuer = deps.issuer ?? "Kerjain Aja Dulu";

  async function requireEnabledTotp(userId: string) {
    const totp = await deps.repository.findTotp(userId);

    if (!totp || totp.enabledAt === null) {
      throw new AppError(404, "Not Found", "Two-factor authentication is not enabled.", {
        code: "TWO_FACTOR_NOT_ENABLED",
      });
    }

    return totp;
  }

  async function verifyCodeFor(userId: string, code: string): Promise<boolean> {
    const totp = await deps.repository.findTotp(userId);

    if (!totp || totp.enabledAt === null) {
      return false;
    }

    try {
      return verifyTotp(deps.secretBox.decrypt(totp.secretEncrypted), code, { at: now() });
    } catch (error) {
      deps.logger?.warn(
        { event: "two_factor.secret_decrypt_failed", userId, err: (error as Error).name },
        "Could not decrypt a TOTP secret",
      );

      return false;
    }
  }

  async function audit(
    context: AuthContext,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await deps.audit?.record({
      organizationId: context.organizationId,
      actorId: context.userId,
      action,
      entityType: "user",
      entityId: context.userId,
      metadata,
    });
  }

  return {
    async enroll(context) {
      const existing = await deps.repository.findTotp(context.userId);

      if (existing?.enabledAt) {
        throw new AppError(409, "Conflict", "Two-factor authentication is already enabled.", {
          code: "TWO_FACTOR_ALREADY_ENABLED",
        });
      }

      const secret = generateTotpSecret();
      const encrypted = deps.secretBox.encrypt(secret);
      const user = await deps.repository.findUser(context.userId);
      const uri = totpUri({
        secret,
        accountName: user?.email ?? context.userId,
        issuer,
      });

      await deps.repository.upsertPendingTotp(context.userId, encrypted);

      return {
        secret,
        otpauthUri: uri,
        qrDataUrl: await totpQrDataUrl(uri),
      };
    },

    async verify(context, input) {
      const existing = await deps.repository.findTotp(context.userId);

      if (!existing) {
        throw new AppError(400, "Validation Error", "Start the enrollment before verifying.", {
          code: "TWO_FACTOR_ENROLLMENT_MISSING",
        });
      }

      if (existing.enabledAt) {
        throw new AppError(409, "Conflict", "Two-factor authentication is already enabled.", {
          code: "TWO_FACTOR_ALREADY_ENABLED",
        });
      }

      const valid = (() => {
        try {
          return verifyTotp(deps.secretBox.decrypt(existing.secretEncrypted), input.code, {
            at: now(),
          });
        } catch {
          return false;
        }
      })();

      if (!valid) {
        throw invalidCode();
      }

      const codes = generateRecoveryCodes(RECOVERY_CODE_COUNT);
      const hashes = codes.map((code) => hashToken(normalizeRecoveryCode(code)));

      await deps.repository.enableTotp(context.userId, hashes, now());
      deps.events?.publish({
        name: "auth.2fa.enabled",
        organizationId: context.organizationId,
        actorId: context.userId,
        occurredAt: now(),
        payload: { entityId: context.userId, version: now().toISOString() },
        dedupeKey: `auth.2fa.enabled:${context.userId}:${now().toISOString()}`,
      });
      await audit(context, "auth.2fa.enabled", { method: "totp" });
      deps.logger?.info(
        { event: "auth.2fa.enabled", userId: context.userId },
        "Two-factor authentication enabled",
      );

      return codes;
    },

    async disable(context, input) {
      await requireEnabledTotp(context.userId);
      let authorized =
        input.code === undefined ? false : await verifyCodeFor(context.userId, input.code);

      if (!authorized && input.password !== undefined) {
        const user = await deps.repository.findUser(context.userId);

        if (user?.passwordHash) {
          authorized = await verifyPassword(user.passwordHash, input.password);
        }
      }

      if (!authorized) {
        throw new AppError(400, "Validation Error", "The confirmation is invalid.", {
          code: "INVALID_TWO_FACTOR_CONFIRMATION",
          errors: [
            {
              path: input.code !== undefined ? "code" : "password",
              message: "Confirm with a valid 2FA code or your password.",
            },
          ],
        });
      }

      await deps.repository.deleteTotp(context.userId);
      deps.events?.publish({
        name: "auth.2fa.disabled",
        organizationId: context.organizationId,
        actorId: context.userId,
        occurredAt: now(),
        payload: { entityId: context.userId, version: now().toISOString() },
        dedupeKey: `auth.2fa.disabled:${context.userId}:${now().toISOString()}`,
      });
      await audit(context, "auth.2fa.disabled", { method: input.code ? "code" : "password" });
      deps.logger?.info(
        { event: "auth.2fa.disabled", userId: context.userId },
        "Two-factor authentication disabled",
      );
    },

    async regenerateRecoveryCodes(context, input) {
      await requireEnabledTotp(context.userId);

      if (!(await verifyCodeFor(context.userId, input.code))) {
        throw invalidCode();
      }

      const codes = generateRecoveryCodes(RECOVERY_CODE_COUNT);
      const hashes = codes.map((code) => hashToken(normalizeRecoveryCode(code)));

      await deps.repository.updateRecoveryCodes(context.userId, hashes, now());
      await audit(context, "auth.2fa.recovery_codes_regenerated", {});

      return codes;
    },

    async status(userId) {
      const totp = await deps.repository.findTotp(userId);

      return {
        enabled: totp?.enabledAt !== null && totp?.enabledAt !== undefined,
        enabledAt: totp?.enabledAt?.toISOString() ?? null,
        recoveryCodesRemaining: totp?.recoveryCodesHash.length ?? 0,
      };
    },

    async isEnabled(userId) {
      const totp = await deps.repository.findTotp(userId);

      return totp?.enabledAt !== null && totp?.enabledAt !== undefined;
    },

    async createChallenge(userId) {
      const challengeToken = createOpaqueToken();
      const expiresAt = new Date(now().getTime() + TOTP_CHALLENGE_TTL_MS);

      await deps.repository.createChallenge({
        userId,
        tokenHash: hashToken(challengeToken),
        expiresAt,
      });

      return { challengeToken, expiresAt };
    },

    async verifyChallenge(input) {
      const challenge = await deps.repository.findChallenge(hashToken(input.challengeToken));

      if (
        !challenge ||
        challenge.consumedAt !== null ||
        challenge.expiresAt.getTime() <= now().getTime()
      ) {
        throw new AppError(401, "Unauthorized", "The two-factor challenge is invalid or expired.", {
          code: "TWO_FACTOR_CHALLENGE_INVALID",
        });
      }

      if (challenge.attempts >= TOTP_CHALLENGE_MAX_ATTEMPTS) {
        throw new AppError(429, "Too Many Requests", "Too many invalid two-factor attempts.", {
          code: "TWO_FACTOR_RATE_LIMITED",
        });
      }

      let method: TwoFactorChallengeResult["method"] | null = null;

      if (input.code !== undefined) {
        method = (await verifyCodeFor(challenge.userId, input.code)) ? "totp" : null;
      } else if (input.recoveryCode !== undefined) {
        const consumed = await deps.repository.consumeRecoveryCode(
          challenge.userId,
          hashToken(normalizeRecoveryCode(input.recoveryCode)),
          now(),
        );
        method = consumed ? "recovery_code" : null;
      }

      if (method === null) {
        const attempts = await deps.repository.incrementChallengeAttempts(challenge.id);

        deps.logger?.warn(
          { event: "auth.2fa.challenge_failed", userId: challenge.userId, attempts },
          "Two-factor challenge failed",
        );

        if (attempts >= TOTP_CHALLENGE_MAX_ATTEMPTS) {
          throw new AppError(429, "Too Many Requests", "Too many invalid two-factor attempts.", {
            code: "TWO_FACTOR_RATE_LIMITED",
          });
        }

        throw new AppError(401, "Unauthorized", "The two-factor code is invalid.", {
          code: "INVALID_TWO_FACTOR_CODE",
          errors: [
            {
              path: input.code !== undefined ? "code" : "recoveryCode",
              message: "Enter a valid code.",
            },
          ],
        });
      }

      const consumed = await deps.repository.consumeChallenge(challenge.id, now());

      if (!consumed) {
        throw new AppError(401, "Unauthorized", "The two-factor challenge is invalid or expired.", {
          code: "TWO_FACTOR_CHALLENGE_INVALID",
        });
      }

      if (method === "totp") {
        await deps.repository.touchTotp(challenge.userId, now());
      }

      deps.logger?.info(
        { event: "auth.2fa.challenge_succeeded", userId: challenge.userId, method },
        "Two-factor challenge succeeded",
      );

      return { userId: challenge.userId, method };
    },
  };
}
