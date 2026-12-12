import { z } from "../zod.js";

import { cardTitleSchema } from "./cards.js";

export const subtaskParamsSchema = z.object({
  subtaskId: z.uuid("Subtask id must be a valid UUID."),
});

export const createSubtaskRequestSchema = z.object({
  title: cardTitleSchema,
  assigneeId: z.uuid("assigneeId must be a valid UUID.").nullish(),
});

export const updateSubtaskRequestSchema = z
  .object({
    title: cardTitleSchema.optional(),
    completed: z.boolean().optional(),
    assigneeId: z.uuid("assigneeId must be a valid UUID.").nullish(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one subtask field to update.",
  });

export type CreateSubtaskRequest = z.infer<typeof createSubtaskRequestSchema>;
export type UpdateSubtaskRequest = z.infer<typeof updateSubtaskRequestSchema>;
