import { z } from "../zod.js";

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .max(128, "Password must be at most 128 characters.");

export const registerRequestSchema = z.object({
  email: z.email("Enter a valid email address.").max(320),
  password: passwordSchema,
  name: z.string().trim().min(1).max(120).optional(),
});

export const registerResponseSchema = z.object({
  status: z.literal("pending_verification"),
});

export const verifyEmailRequestSchema = z.object({
  token: z.string().min(20).max(512),
});

export const verifyEmailResponseSchema = z.object({
  status: z.literal("verified"),
});

export const resendVerificationRequestSchema = z.object({
  email: z.email("Enter a valid email address.").max(320),
});

export const resendVerificationResponseSchema = z.object({
  status: z.literal("sent"),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;
export type ResendVerificationRequest = z.infer<typeof resendVerificationRequestSchema>;
