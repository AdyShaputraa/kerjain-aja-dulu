import { z } from "../zod.js";

export const AUDIT_LOG_MAX_RANGE_DAYS = 366;
export const AUDIT_LOG_DEFAULT_LIMIT = 25;
export const AUDIT_LOG_MAX_LIMIT = 100;

export const auditLogQuerySchema = z
  .object({
    actor: z.uuid("actor must be a valid user id.").optional(),
    action: z.string().trim().min(1).max(120).optional(),
    entityType: z.string().trim().min(1).max(64).optional(),
    entityId: z.string().trim().min(1).max(128).optional(),
    from: z.iso.date("from must use YYYY-MM-DD.").optional(),
    to: z.iso.date("to must use YYYY-MM-DD.").optional(),
    cursor: z.string().min(1).max(512).optional(),
    limit: z.coerce.number().int().min(1).max(AUDIT_LOG_MAX_LIMIT).default(AUDIT_LOG_DEFAULT_LIMIT),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.from || !value.to) {
      return;
    }

    const from = Date.parse(`${value.from}T00:00:00.000Z`);
    const to = Date.parse(`${value.to}T00:00:00.000Z`);

    if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "Use an ascending date range.",
      });

      return;
    }

    if ((to - from) / 86_400_000 > AUDIT_LOG_MAX_RANGE_DAYS) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: `The date range cannot exceed ${AUDIT_LOG_MAX_RANGE_DAYS} days.`,
      });
    }
  });

export const auditLogSchema = z.object({
  id: z.uuid(),
  actorId: z.uuid().nullable(),
  actorName: z.string().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
});

export const auditLogListResponseSchema = z.object({
  logs: z.array(auditLogSchema),
  nextCursor: z.string().nullable(),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
