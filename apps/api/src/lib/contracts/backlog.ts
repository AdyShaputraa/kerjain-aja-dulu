import { z } from "../zod.js";

import { cardSchema } from "./cards.js";

export const backlogCardSchema = cardSchema.extend({
  boardName: z.string(),
  listName: z.string(),
});

export const backlogResponseSchema = z.object({
  cards: z.array(backlogCardSchema),
});

export const backlogCardResponseSchema = z.object({
  card: cardSchema,
});

export const assignCardSprintRequestSchema = z.object({
  sprintId: z.uuid("sprintId must be a valid UUID."),
});

export const moveBacklogCardRequestSchema = z.object({
  beforeId: z.uuid("beforeId must be a valid UUID.").nullish(),
  afterId: z.uuid("afterId must be a valid UUID.").nullish(),
});

export type AssignCardSprintRequest = z.infer<typeof assignCardSprintRequestSchema>;
export type MoveBacklogCardRequest = z.infer<typeof moveBacklogCardRequestSchema>;
