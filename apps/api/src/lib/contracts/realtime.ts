import { z } from "../zod.js";

export const REAL_TIME_EVENT_TYPES = [
  "list.created",
  "list.updated",
  "list.moved",
  "list.archived",
  "card.created",
  "card.updated",
  "card.moved",
  "card.deleted",
  "card.sprint_changed",
  "card.backlog_reordered",
  "card.custom_field_changed",
] as const;

export const PROJECT_REAL_TIME_EVENT_TYPES = [
  "sprint.created",
  "sprint.updated",
  "sprint.deleted",
  "sprint.started",
  "sprint.completed",
  "card.sprint_changed",
  "card.backlog_reordered",
] as const;

export type RealTimeEventType = (typeof REAL_TIME_EVENT_TYPES)[number];
export type ProjectRealTimeEventType = (typeof PROJECT_REAL_TIME_EVENT_TYPES)[number];

export const realTimeEnvelopeSchema = z.object({
  id: z.string().min(1),
  type: z.enum(REAL_TIME_EVENT_TYPES),
  boardId: z.uuid(),
  entityId: z.uuid(),
  version: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const projectRealTimeEnvelopeSchema = z.object({
  id: z.string().min(1),
  type: z.enum(PROJECT_REAL_TIME_EVENT_TYPES),
  projectId: z.uuid(),
  entityId: z.uuid(),
  version: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const presenceMemberSchema = z.object({
  userId: z.uuid(),
  name: z.string().nullable(),
  email: z.string(),
  joinedAt: z.string(),
  lastSeenAt: z.string(),
});

export const presenceResponseSchema = z.object({
  users: z.array(presenceMemberSchema),
});

export const boardRoomParamsSchema = z.object({
  boardId: z.uuid("Board id must be a valid UUID."),
});

export const boardRoomRequestSchema = z.object({
  boardId: z.uuid("Board id must be a valid UUID."),
});

export const projectRoomRequestSchema = z.object({
  projectId: z.uuid("Project id must be a valid UUID."),
});

export type RealTimeEnvelope = z.infer<typeof realTimeEnvelopeSchema>;
export type ProjectRealTimeEnvelope = z.infer<typeof projectRealTimeEnvelopeSchema>;
export type PresenceMember = z.infer<typeof presenceMemberSchema>;
export type BoardRoomRequest = z.infer<typeof boardRoomRequestSchema>;
