import { z } from "../zod.js";

export const LABEL_NAME_MAX = 30;

export const LABEL_PALETTE = [
  "slate",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
] as const;

export const LABEL_HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

export const labelNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(LABEL_NAME_MAX, `Name must be at most ${LABEL_NAME_MAX} characters.`);

export const labelColorSchema = z.union(
  [
    z.enum(LABEL_PALETTE),
    z.string().regex(LABEL_HEX_PATTERN, "Use a palette name or a #rrggbb color."),
  ],
  { error: "Use a palette name or a #rrggbb color." },
);

export const labelSchema = z.object({
  id: z.uuid(),
  boardId: z.uuid(),
  name: z.string(),
  color: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const labelResponseSchema = z.object({
  label: labelSchema,
});

export const labelCollectionResponseSchema = z.object({
  labels: z.array(labelSchema),
});

export const labelParamsSchema = z.object({
  labelId: z.uuid("Label id must be a valid UUID."),
});

export const cardLabelParamsSchema = z.object({
  cardId: z.uuid("Card id must be a valid UUID."),
  labelId: z.uuid("Label id must be a valid UUID."),
});

export const createLabelRequestSchema = z.object({
  name: labelNameSchema,
  color: labelColorSchema.default("blue"),
});

export const updateLabelRequestSchema = z
  .object({
    name: labelNameSchema.optional(),
    color: labelColorSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one label field to update.",
  });

export type CreateLabelRequest = z.infer<typeof createLabelRequestSchema>;
export type UpdateLabelRequest = z.infer<typeof updateLabelRequestSchema>;
export type LabelColor = z.infer<typeof labelColorSchema>;
