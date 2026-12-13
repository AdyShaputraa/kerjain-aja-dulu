import { z } from "../zod.js";

import { cardSchema } from "./cards.js";
import { checklistItemSchema } from "./checklists.js";
import { cardCustomFieldEntrySchema } from "./custom-fields.js";
import { labelSchema } from "./labels.js";

export const CARD_ASSIGNEES_MAX = 50;

export const cardAssigneeSchema = z.object({
  userId: z.uuid(),
  name: z.string().nullable(),
  email: z.string(),
});

export const subtaskSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  completedAt: z.string().nullable(),
  assignees: z.array(cardAssigneeSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const cardDetailSchema = cardSchema.extend({
  labels: z.array(labelSchema),
  assignees: z.array(cardAssigneeSchema),
  checklistItems: z.array(checklistItemSchema),
  subtasks: z.array(subtaskSchema),
  customFields: z.array(cardCustomFieldEntrySchema),
});

export const cardDetailResponseSchema = z.object({
  card: cardDetailSchema,
});

export const setAssigneesRequestSchema = z.object({
  userIds: z
    .array(z.uuid("userIds must contain valid UUIDs."))
    .max(CARD_ASSIGNEES_MAX, `A card can have at most ${CARD_ASSIGNEES_MAX} assignees.`)
    .refine((userIds) => new Set(userIds).size === userIds.length, {
      message: "userIds must not contain duplicates.",
    }),
});

export const assigneeParamsSchema = z.object({
  cardId: z.uuid("Card id must be a valid UUID."),
  userId: z.uuid("User id must be a valid UUID."),
});

export type SetAssigneesRequest = z.infer<typeof setAssigneesRequestSchema>;
