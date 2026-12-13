import { z } from "../zod.js";

export const ACTIVITY_LIMIT_MAX = 50;
export const ACTIVITY_LIMIT_DEFAULT = 20;

export const activityActorSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  email: z.string(),
});

export const activitySchema = z.object({
  id: z.uuid(),
  verb: z.string(),
  entityType: z.string(),
  entityId: z.uuid(),
  boardId: z.uuid().nullable(),
  sprintId: z.uuid().nullable(),
  cardId: z.uuid().nullable(),
  actor: activityActorSchema,
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

export const activityListResponseSchema = z.object({
  activities: z.array(activitySchema),
  nextCursor: z.string().nullable(),
});

export const activityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(ACTIVITY_LIMIT_MAX).default(ACTIVITY_LIMIT_DEFAULT),
  cursor: z.string().min(1).max(512).optional(),
});

export type ActivityQuery = z.infer<typeof activityQuerySchema>;
