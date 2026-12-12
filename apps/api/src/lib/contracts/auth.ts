import { z } from "../zod.js";

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const REFRESH_COOKIE_NAME = "kad_refresh";
export const CSRF_COOKIE_NAME = "kad_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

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

export const loginRequestSchema = z.object({
  email: z.email("Enter a valid email address.").max(320),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const authUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string().nullable(),
  locale: z.string(),
  timezone: z.string(),
});

export const loginResponseSchema = z.object({
  accessToken: z.string(),
  tokenType: z.literal("Bearer"),
  expiresIn: z.number().int(),
  csrfToken: z.string(),
  user: authUserSchema,
});

export const meUserSchema = authUserSchema.extend({
  emailVerifiedAt: z.string().nullable(),
});

export const membershipSummarySchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  role: z.enum(["owner", "admin", "member", "viewer"]),
  status: z.literal("active"),
});

export const meResponseSchema = z.object({
  user: meUserSchema,
  memberships: z.array(membershipSummarySchema),
});

export const refreshResponseSchema = z.object({
  accessToken: z.string(),
  tokenType: z.literal("Bearer"),
  expiresIn: z.number().int(),
  csrfToken: z.string(),
});

export const forgotPasswordRequestSchema = z.object({
  email: z.email("Enter a valid email address.").max(320),
});

export const forgotPasswordResponseSchema = z.object({
  status: z.literal("accepted"),
});

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(20).max(512),
  password: passwordSchema,
});

export const resetPasswordResponseSchema = z.object({
  status: z.literal("password_reset"),
});

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password.").max(128),
  newPassword: passwordSchema,
});

export const changePasswordResponseSchema = z.object({
  status: z.literal("password_changed"),
});

export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;
export type ResendVerificationRequest = z.infer<typeof resendVerificationRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
