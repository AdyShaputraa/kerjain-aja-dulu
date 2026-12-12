import { z } from "../zod.js";

export const CHECKLIST_CONTENT_MAX = 200;

export const checklistContentSchema = z
  .string()
  .trim()
  .min(1, "Content is required.")
  .max(CHECKLIST_CONTENT_MAX, `Content must be at most ${CHECKLIST_CONTENT_MAX} characters.`);

export const checklistItemSchema = z.object({
  id: z.uuid(),
  cardId: z.uuid(),
  content: z.string(),
  position: z.string(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const checklistItemResponseSchema = z.object({
  item: checklistItemSchema,
});

export const checklistCollectionResponseSchema = z.object({
  items: z.array(checklistItemSchema),
});

export const checklistCardParamsSchema = z.object({
  cardId: z.uuid("Card id must be a valid UUID."),
});

export const checklistItemParamsSchema = z.object({
  itemId: z.uuid("Checklist item id must be a valid UUID."),
});

export const createChecklistItemRequestSchema = z.object({
  content: checklistContentSchema,
});

export const updateChecklistItemRequestSchema = z
  .object({
    content: checklistContentSchema.optional(),
    completed: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide content or a completion state.",
  });

export const moveChecklistItemRequestSchema = z.object({
  beforeId: z.uuid("beforeId must be a valid UUID.").nullish(),
  afterId: z.uuid("afterId must be a valid UUID.").nullish(),
});

export type CreateChecklistItemRequest = z.infer<typeof createChecklistItemRequestSchema>;
export type UpdateChecklistItemRequest = z.infer<typeof updateChecklistItemRequestSchema>;
export type MoveChecklistItemRequest = z.infer<typeof moveChecklistItemRequestSchema>;
