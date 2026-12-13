import { z } from "../zod.js";

export const DATA_EXPORT_TTL_HOURS = 24;
export const ACCOUNT_DELETION_GRACE_DAYS = 30;
export const RETENTION_ACTIVITY_MIN_DAYS = 7;
export const RETENTION_ACTIVITY_MAX_DAYS = 3650;

export const exportParamsSchema = z.object({ exportId: z.uuid() });

export const dataExportSchema = z.object({
  id: z.uuid(),
  status: z.enum(["queued", "processing", "ready", "failed"]),
  error: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const dataExportResponseSchema = z.object({ export: dataExportSchema });
export const dataExportListResponseSchema = z.object({ exports: z.array(dataExportSchema) });

export const dataExportDownloadResponseSchema = z.object({
  url: z.string(),
  expiresAt: z.string(),
});

export const accountDeletionRequestSchema = z
  .object({
    password: z.string().min(1).max(256).optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6 digit code from your authenticator app.")
      .optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((value) => value.password !== undefined || value.code !== undefined, {
    message: "Confirm the request with your password or a 2FA code.",
    path: ["password"],
  });

export const accountDeletionCancelRequestSchema = z
  .object({
    email: z.email(),
    password: z.string().min(1).max(256),
  })
  .strict();

export const accountDeletionSchema = z.object({
  id: z.uuid(),
  status: z.enum(["pending", "completed", "cancelled"]),
  requestedAt: z.string(),
  scheduledFor: z.string(),
  reason: z.string().nullable(),
});

export const accountDeletionResponseSchema = z.object({
  deletion: accountDeletionSchema.nullable(),
});

const retentionRange = z
  .number()
  .int()
  .min(RETENTION_ACTIVITY_MIN_DAYS)
  .max(RETENTION_ACTIVITY_MAX_DAYS);

export const retentionSchema = z.object({
  activityDays: z.number().int(),
  notificationDays: z.number().int(),
  exportHours: z.number().int(),
  updatedAt: z.string(),
});

export const updateRetentionRequestSchema = z
  .object({
    activityDays: retentionRange.optional(),
    notificationDays: retentionRange.optional(),
    exportHours: z.number().int().min(1).max(720).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Send at least one retention setting.",
  });

export const retentionResponseSchema = z.object({ retention: retentionSchema });

export type AccountDeletionRequest = z.infer<typeof accountDeletionRequestSchema>;
export type AccountDeletionCancelRequest = z.infer<typeof accountDeletionCancelRequestSchema>;
export type UpdateRetentionRequest = z.infer<typeof updateRetentionRequestSchema>;
