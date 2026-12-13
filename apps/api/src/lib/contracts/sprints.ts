import { z } from "../zod.js";

import { cardSchema } from "./cards.js";

export const SPRINT_NAME_MAX = 120;
export const SPRINT_GOAL_MAX = 2000;
export const SPRINT_STATUSES = ["planned", "active", "completed"] as const;
export const SPRINT_CARRY_OVER_TARGETS = ["backlog", "sprint"] as const;

export const sprintStatusSchema = z.enum(SPRINT_STATUSES);

export const sprintNameSchema = z
  .string()
  .trim()
  .min(1, "Sprint name is required.")
  .max(SPRINT_NAME_MAX, `Sprint name must be at most ${SPRINT_NAME_MAX} characters.`);

export const sprintGoalSchema = z
  .string()
  .trim()
  .max(SPRINT_GOAL_MAX, `Sprint goal must be at most ${SPRINT_GOAL_MAX} characters.`)
  .nullable();

export const sprintDateSchema = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .nullable()
  .describe("ISO 8601 date or date-time, or null to clear it.");

function hasValidDateRange(value: { startDate?: string | null; endDate?: string | null }): boolean {
  if (value.startDate === undefined || value.startDate === null) {
    return true;
  }

  if (value.endDate === undefined || value.endDate === null) {
    return true;
  }

  return new Date(value.endDate).getTime() >= new Date(value.startDate).getTime();
}

const dateRangeOptions = {
  message: "End date must be on or after the start date.",
  path: ["endDate"],
};

export const sprintSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  goal: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  status: sprintStatusSchema,
  cardCount: z.number().int().nonnegative(),
  createdById: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const sprintCollectionResponseSchema = z.object({
  sprints: z.array(sprintSchema),
});

export const sprintResponseSchema = z.object({
  sprint: sprintSchema,
});

export const sprintBoardSchema = z.object({
  sprint: sprintSchema,
  boards: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
    }),
  ),
  lists: z.array(
    z.object({
      id: z.uuid(),
      boardId: z.uuid(),
      name: z.string(),
      position: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  cards: z.array(cardSchema),
});

export const sprintBoardResponseSchema = z.object({
  board: sprintBoardSchema,
});

export const sprintParamsSchema = z.object({
  sprintId: z.uuid("Sprint id must be a valid UUID."),
});

export const projectParamsSchema = z.object({
  projectId: z.uuid("Project id must be a valid UUID."),
});

export const createSprintRequestSchema = z
  .object({
    name: sprintNameSchema,
    goal: sprintGoalSchema.optional(),
    startDate: sprintDateSchema.optional(),
    endDate: sprintDateSchema.optional(),
  })
  .refine(hasValidDateRange, dateRangeOptions);

export const updateSprintRequestSchema = z
  .object({
    name: sprintNameSchema.optional(),
    goal: sprintGoalSchema.optional(),
    startDate: sprintDateSchema.optional(),
    endDate: sprintDateSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one sprint field to update.",
  })
  .refine(hasValidDateRange, dateRangeOptions);

export const startSprintRequestSchema = z
  .object({
    startDate: sprintDateSchema.optional(),
    endDate: sprintDateSchema.optional(),
  })
  .refine(hasValidDateRange, dateRangeOptions);

export const completeSprintRequestSchema = z
  .object({
    carryOver: z.enum(SPRINT_CARRY_OVER_TARGETS).default("backlog"),
    carryOverSprintId: z.uuid("carryOverSprintId must be a valid UUID.").optional(),
  })
  .refine(
    (value) =>
      value.carryOver === "sprint"
        ? value.carryOverSprintId !== undefined
        : value.carryOverSprintId === undefined,
    {
      message: "Choose a target sprint when carrying cards into a sprint.",
      path: ["carryOverSprintId"],
    },
  );

export type SprintStatus = (typeof SPRINT_STATUSES)[number];
export type SprintCarryOverTarget = (typeof SPRINT_CARRY_OVER_TARGETS)[number];
export type CreateSprintRequest = z.infer<typeof createSprintRequestSchema>;
export type UpdateSprintRequest = z.infer<typeof updateSprintRequestSchema>;
export type StartSprintRequest = z.infer<typeof startSprintRequestSchema>;
export type CompleteSprintRequest = z.infer<typeof completeSprintRequestSchema>;
