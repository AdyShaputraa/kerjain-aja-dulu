import { z } from "../zod.js";

export const AUTOMATION_TRIGGER_TYPES = ["card.moved"] as const;
export const AUTOMATION_ACTION_TYPES = [
  "set_assignee",
  "add_label",
  "remove_label",
  "send_notification",
] as const;
export const AUTOMATION_RUN_STATUSES = ["success", "failed"] as const;

export const automationRuleParamsSchema = z.object({ ruleId: z.uuid() });
export const automationProjectParamsSchema = z.object({ projectId: z.uuid() });

const triggerConfigSchema = z
  .object({
    toListId: z.uuid("triggerConfig.toListId must be a valid list id."),
    fromListId: z.uuid("triggerConfig.fromListId must be a valid list id.").optional(),
  })
  .strict();

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set_assignee"), userId: z.uuid() }).strict(),
  z.object({ type: z.literal("add_label"), labelId: z.uuid() }).strict(),
  z.object({ type: z.literal("remove_label"), labelId: z.uuid() }).strict(),
  z
    .object({
      type: z.literal("send_notification"),
      userId: z.uuid(),
      title: z.string().trim().min(1).max(160).optional(),
      body: z.string().trim().min(1).max(500).optional(),
    })
    .strict(),
]);

const actionsSchema = z
  .array(actionSchema)
  .min(1, "Add at least one action.")
  .max(10, "Use at most 10 actions.")
  .superRefine((actions, context) => {
    const seen = new Set<string>();

    actions.forEach((action, index) => {
      const key =
        action.type === "set_assignee" || action.type === "send_notification"
          ? `${action.type}:${action.userId}`
          : `${action.type}:${action.labelId}`;

      if (seen.has(key)) {
        context.addIssue({
          code: "custom",
          path: [index],
          message: "This action is duplicated.",
        });
      }

      seen.add(key);
    });
  });

const ruleFields = {
  name: z.string().trim().min(1, "Name is required.").max(120),
  triggerType: z.literal("card.moved").default("card.moved"),
  triggerConfig: triggerConfigSchema,
  actions: actionsSchema,
  enabled: z.boolean().default(true),
};

export const createAutomationRuleRequestSchema = z
  .object(ruleFields)
  .strict()
  .refine(
    (value) =>
      value.triggerConfig.fromListId === undefined ||
      value.triggerConfig.fromListId !== value.triggerConfig.toListId,
    {
      message: "The source and target lists must differ.",
      path: ["triggerConfig", "fromListId"],
    },
  );

export const updateAutomationRuleRequestSchema = z
  .object({
    name: ruleFields.name.optional(),
    triggerConfig: triggerConfigSchema.optional(),
    actions: actionsSchema.optional(),
    enabled: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Send at least one field to update.",
  });

export const automationRunQuerySchema = z
  .object({
    status: z.enum(AUTOMATION_RUN_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().min(1).max(512).optional(),
  })
  .strict();

const automationActionSchema = z.object({
  type: z.enum(AUTOMATION_ACTION_TYPES),
  userId: z.uuid().optional(),
  labelId: z.uuid().optional(),
  title: z.string().optional(),
  body: z.string().optional(),
});

export const automationRuleSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  triggerType: z.literal("card.moved"),
  triggerConfig: z.object({
    toListId: z.uuid(),
    fromListId: z.uuid().optional(),
  }),
  actions: z.array(automationActionSchema),
  enabled: z.boolean(),
  createdById: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const automationRuleResponseSchema = z.object({ rule: automationRuleSchema });
export const automationRuleListResponseSchema = z.object({
  rules: z.array(automationRuleSchema),
});

export const automationActionResultSchema = z.object({
  type: z.enum(AUTOMATION_ACTION_TYPES),
  status: z.enum(["success", "failed", "skipped"]),
  message: z.string().nullable(),
});

export const automationRunSchema = z.object({
  id: z.uuid(),
  ruleId: z.uuid(),
  cardId: z.uuid().nullable(),
  eventId: z.string(),
  status: z.enum(AUTOMATION_RUN_STATUSES),
  actionsResult: z.array(automationActionResultSchema),
  error: z.string().nullable(),
  startedAt: z.string(),
  finishedAt: z.string(),
});

export const automationRunListResponseSchema = z.object({
  runs: z.array(automationRunSchema),
  nextCursor: z.string().nullable(),
});

export type CreateAutomationRuleRequest = z.infer<typeof createAutomationRuleRequestSchema>;
export type UpdateAutomationRuleRequest = z.infer<typeof updateAutomationRuleRequestSchema>;
export type AutomationRunQuery = z.infer<typeof automationRunQuerySchema>;
export type AutomationAction = z.infer<typeof actionSchema>;
export type AutomationActionResult = z.infer<typeof automationActionResultSchema>;
