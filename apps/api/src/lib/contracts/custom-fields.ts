import { z } from "../zod.js";

export const CUSTOM_FIELD_TYPES = ["text", "number", "date", "select"] as const;
export const CUSTOM_FIELD_NAME_MAX = 80;
export const CUSTOM_FIELD_KEY_MAX = 40;
export const CUSTOM_FIELD_OPTIONS_MAX = 50;
export const CUSTOM_FIELD_OPTION_MAX = 80;
export const CUSTOM_FIELD_TEXT_MAX = 2000;
export const CUSTOM_FIELD_NUMBER_MAX = 99_999_999_999_999;

export const customFieldTypeSchema = z.enum(CUSTOM_FIELD_TYPES);

export const customFieldNameSchema = z
  .string()
  .trim()
  .min(1, "Field name is required.")
  .max(CUSTOM_FIELD_NAME_MAX, `Field name must be at most ${CUSTOM_FIELD_NAME_MAX} characters.`);

export const customFieldKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Field key is required.")
  .max(CUSTOM_FIELD_KEY_MAX, `Field key must be at most ${CUSTOM_FIELD_KEY_MAX} characters.`)
  .regex(
    /^[a-z0-9_]+$/,
    "Field key may only contain letters, numbers, and underscores (for example: priority).",
  );

export const customFieldOptionsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Options cannot be empty.")
      .max(
        CUSTOM_FIELD_OPTION_MAX,
        `Options must be at most ${CUSTOM_FIELD_OPTION_MAX} characters.`,
      ),
  )
  .max(CUSTOM_FIELD_OPTIONS_MAX, `A field can have at most ${CUSTOM_FIELD_OPTIONS_MAX} options.`);

export const customFieldSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  key: z.string(),
  type: customFieldTypeSchema,
  options: z.array(z.string()),
  required: z.boolean(),
  position: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const customFieldCollectionResponseSchema = z.object({
  customFields: z.array(customFieldSchema),
});

export const customFieldResponseSchema = z.object({
  customField: customFieldSchema,
});

export const customFieldParamsSchema = z.object({
  fieldId: z.uuid("Field id must be a valid UUID."),
});

export const customFieldProjectParamsSchema = z.object({
  projectId: z.uuid("Project id must be a valid UUID."),
});

export const customFieldCardParamsSchema = z.object({
  cardId: z.uuid("Card id must be a valid UUID."),
  fieldId: z.uuid("Field id must be a valid UUID."),
});

function optionKey(option: string): string {
  return option.trim().toLowerCase();
}

export function validateCustomFieldOptions(
  type: (typeof CUSTOM_FIELD_TYPES)[number],
  options: string[],
  errors: { path: (string | number)[]; message: string }[],
): void {
  if (type !== "select") {
    if (options.length > 0) {
      errors.push({
        path: ["options"],
        message: "Only select fields can define options.",
      });
    }

    return;
  }

  if (options.length === 0) {
    errors.push({
      path: ["options"],
      message: "Select fields need at least one option.",
    });

    return;
  }

  const seen = new Set<string>();

  for (const [index, option] of options.entries()) {
    const key = optionKey(option);

    if (seen.has(key)) {
      errors.push({
        path: ["options", index],
        message: "Options must be unique.",
      });
    }

    seen.add(key);
  }
}

export const createCustomFieldRequestSchema = z
  .object({
    name: customFieldNameSchema,
    key: customFieldKeySchema,
    type: customFieldTypeSchema,
    options: customFieldOptionsSchema.default([]),
    required: z.boolean().default(false),
  })
  .superRefine((value, context) => {
    const errors: { path: (string | number)[]; message: string }[] = [];

    validateCustomFieldOptions(value.type, value.options, errors);

    for (const error of errors) {
      context.addIssue({ code: "custom", ...error });
    }
  });

export const updateCustomFieldRequestSchema = z
  .object({
    name: customFieldNameSchema.optional(),
    key: customFieldKeySchema.optional(),
    type: customFieldTypeSchema.optional(),
    options: customFieldOptionsSchema.optional(),
    required: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one custom field value to update.",
  })
  .superRefine((value, context) => {
    if (value.type === "select" && value.options !== undefined) {
      const errors: { path: (string | number)[]; message: string }[] = [];

      validateCustomFieldOptions(value.type, value.options, errors);

      for (const error of errors) {
        context.addIssue({ code: "custom", ...error });
      }
    }
  });

export const customFieldValueSchema = z.union([
  z.string().max(CUSTOM_FIELD_TEXT_MAX),
  z.number(),
  z.null(),
]);

export const setCustomFieldValueRequestSchema = z.object({
  value: customFieldValueSchema,
});

export const customFieldValueEntrySchema = customFieldSchema.extend({
  value: z.union([z.string(), z.number(), z.null()]),
});

export const cardCustomFieldEntrySchema = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  type: customFieldTypeSchema,
  options: z.array(z.string()),
  required: z.boolean(),
  value: z.union([z.string(), z.number(), z.null()]),
});

export const customFieldValueResponseSchema = z.object({
  customField: customFieldValueEntrySchema,
});

export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];
export type CreateCustomFieldRequest = z.infer<typeof createCustomFieldRequestSchema>;
export type UpdateCustomFieldRequest = z.infer<typeof updateCustomFieldRequestSchema>;
export type SetCustomFieldValueRequest = z.infer<typeof setCustomFieldValueRequestSchema>;
export type CustomFieldValueInput = z.infer<typeof customFieldValueSchema>;
