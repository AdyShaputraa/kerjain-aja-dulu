import { z } from "../zod.js";

export const TOTP_CODE_LENGTH = 6;
export const TOTP_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const TOTP_CHALLENGE_MAX_ATTEMPTS = 5;
export const RECOVERY_CODE_COUNT = 10;

const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6 digit code from your authenticator app.");

const recoveryCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/, "Enter a recovery code like ABCD-EFGH.");

export const twoFactorVerifyRequestSchema = z.object({ code: codeSchema }).strict();

export const twoFactorDisableRequestSchema = z
  .object({
    password: z.string().min(1).max(256).optional(),
    code: codeSchema.optional(),
  })
  .strict()
  .refine((value) => value.password !== undefined || value.code !== undefined, {
    message: "Provide your password or a valid 2FA code.",
    path: ["password"],
  });

export const twoFactorRegenerateRequestSchema = z.object({ code: codeSchema }).strict();

export const twoFactorChallengeRequestSchema = z
  .object({
    challengeToken: z.string().min(20).max(512),
    code: codeSchema.optional(),
    recoveryCode: recoveryCodeSchema.optional(),
  })
  .strict()
  .refine((value) => (value.code === undefined) !== (value.recoveryCode === undefined), {
    message: "Provide either a TOTP code or a recovery code.",
    path: ["code"],
  });

export const twoFactorEnrollmentSchema = z.object({
  secret: z.string(),
  otpauthUri: z.string(),
  qrDataUrl: z.string().nullable(),
});

export const twoFactorEnrollmentResponseSchema = z.object({
  enrollment: twoFactorEnrollmentSchema,
});

export const twoFactorStatusSchema = z.object({
  enabled: z.boolean(),
  enabledAt: z.string().nullable(),
  recoveryCodesRemaining: z.number().int().nonnegative(),
});

export const twoFactorStatusResponseSchema = z.object({ status: twoFactorStatusSchema });

export const twoFactorVerifyResponseSchema = z.object({
  status: z.literal("enabled"),
  recoveryCodes: z.array(z.string()),
});

export const twoFactorRecoverResponseSchema = z.object({
  status: z.literal("disabled"),
});

export const recoveryCodeResponseSchema = z.object({
  recoveryCodes: z.array(z.string()),
});

export const twoFactorChallengeResponseSchema = z.object({
  status: z.literal("2fa_required"),
  challengeToken: z.string(),
  expiresAt: z.string(),
});

export type TwoFactorVerifyRequest = z.infer<typeof twoFactorVerifyRequestSchema>;
export type TwoFactorDisableRequest = z.infer<typeof twoFactorDisableRequestSchema>;
export type TwoFactorChallengeRequest = z.infer<typeof twoFactorChallengeRequestSchema>;
