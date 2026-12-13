import { z } from "../zod.js";

export const CARD_TITLE_MAX = 200;
export const CARD_TYPES = ["task", "bug", "story"] as const;

export const cardTypeSchema = z.enum(CARD_TYPES).describe("Card type: task, bug, or story.");

export type CardType = (typeof CARD_TYPES)[number];
export const CARD_DESCRIPTION_MAX = 20000;

export const cardTitleSchema = z
  .string()
  .trim()
  .min(1, "Title is required.")
  .max(CARD_TITLE_MAX, `Title must be at most ${CARD_TITLE_MAX} characters.`);

export const cardDescriptionSchema = z
  .string()
  .trim()
  .max(CARD_DESCRIPTION_MAX, `Description must be at most ${CARD_DESCRIPTION_MAX} characters.`)
  .nullable();

export const cardDueDateSchema = z.iso
  .datetime({ offset: true })
  .nullable()
  .describe("ISO 8601 due date, or null to clear it.");

export const cardSchema = z.object({
  id: z.uuid(),
  boardId: z.uuid(),
  listId: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  type: cardTypeSchema,
  position: z.string(),
  sprintId: z.uuid().nullable(),
  backlogRank: z.string().nullable(),
  dueDate: z.string().nullable(),
  parentCardId: z.uuid().nullable(),
  isSubtask: z.boolean(),
  completedAt: z.string().nullable(),
  createdById: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const cardResponseSchema = z.object({
  card: cardSchema,
});

export const cardCollectionResponseSchema = z.object({
  cards: z.array(cardSchema),
});

export const listParamsSchema = z.object({
  listId: z.uuid("List id must be a valid UUID."),
});

export const cardParamsSchema = z.object({
  cardId: z.uuid("Card id must be a valid UUID."),
});

export const createCardRequestSchema = z.object({
  title: cardTitleSchema,
  description: cardDescriptionSchema.optional(),
  type: cardTypeSchema.optional(),
  dueDate: cardDueDateSchema.optional(),
});

export const updateCardRequestSchema = z
  .object({
    title: cardTitleSchema.optional(),
    description: cardDescriptionSchema.optional(),
    type: cardTypeSchema.optional(),
    dueDate: cardDueDateSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one card field to update.",
  });

export const moveCardRequestSchema = z.object({
  listId: z.uuid("listId must be a valid UUID."),
  beforeId: z.uuid("beforeId must be a valid UUID.").nullish(),
  afterId: z.uuid("afterId must be a valid UUID.").nullish(),
});

export type CreateCardRequest = z.infer<typeof createCardRequestSchema>;
export type UpdateCardRequest = z.infer<typeof updateCardRequestSchema>;
export type MoveCardRequest = z.infer<typeof moveCardRequestSchema>;
