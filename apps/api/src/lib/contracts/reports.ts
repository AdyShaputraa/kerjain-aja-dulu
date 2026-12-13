import { z } from "../zod.js";

export const REPORT_RANGE_MAX_DAYS = 366;

function hasInvalidRange(value: { from?: string | undefined; to?: string | undefined }): boolean {
  if (!value.from || !value.to) {
    return false;
  }

  const from = Date.parse(`${value.from}T00:00:00.000Z`);
  const to = Date.parse(`${value.to}T00:00:00.000Z`);

  if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
    return true;
  }

  return (to - from) / 86_400_000 > REPORT_RANGE_MAX_DAYS;
}

export const reportRangeQuerySchema = z
  .object({
    from: z.iso.date("from must use YYYY-MM-DD.").optional(),
    to: z.iso.date("to must use YYYY-MM-DD.").optional(),
  })
  .strict()
  .refine((value) => !hasInvalidRange(value), {
    message: `Use an ascending date range of at most ${REPORT_RANGE_MAX_DAYS} days.`,
    path: ["to"],
  });

export const projectReportParamsSchema = z.object({ projectId: z.uuid() });

export const burndownQuerySchema = z.object({ sprintId: z.uuid() }).strict();

const reportRangeSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
});

export const reportSummarySchema = z.object({
  projectId: z.uuid(),
  range: reportRangeSchema,
  totals: z.object({
    cards: z.number().int().nonnegative(),
    completed: z.number().int().nonnegative(),
    overdue: z.number().int().nonnegative(),
    unassigned: z.number().int().nonnegative(),
  }),
  byList: z.array(
    z.object({
      listId: z.uuid(),
      name: z.string(),
      boardId: z.uuid(),
      count: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
    }),
  ),
  byType: z.array(
    z.object({
      type: z.enum(["task", "bug", "story"]),
      count: z.number().int().nonnegative(),
    }),
  ),
  byAssignee: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().nullable(),
      email: z.string(),
      count: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
    }),
  ),
});

export const reportSummaryResponseSchema = z.object({ summary: reportSummarySchema });

export const reportWorkloadSchema = z.object({
  projectId: z.uuid(),
  range: reportRangeSchema,
  members: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().nullable(),
      email: z.string(),
      assigned: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
      overdue: z.number().int().nonnegative(),
      byType: z.object({
        task: z.number().int().nonnegative(),
        bug: z.number().int().nonnegative(),
        story: z.number().int().nonnegative(),
      }),
    }),
  ),
  unassigned: z.number().int().nonnegative(),
});

export const reportWorkloadResponseSchema = z.object({ workload: reportWorkloadSchema });

export const reportBurndownSchema = z.object({
  projectId: z.uuid(),
  sprint: z.object({
    id: z.uuid(),
    name: z.string(),
    status: z.enum(["planned", "active", "completed"]),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
  }),
  points: z.array(
    z.object({
      date: z.string(),
      remaining: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
      total: z.number().int().nonnegative(),
      projected: z.boolean(),
    }),
  ),
});

export const reportBurndownResponseSchema = z.object({ burndown: reportBurndownSchema });

export const reportThroughputSchema = z.object({
  projectId: z.uuid(),
  sprints: z.array(
    z.object({
      sprintId: z.uuid(),
      name: z.string(),
      startDate: z.string().nullable(),
      endDate: z.string().nullable(),
      completedCards: z.number().int().nonnegative(),
      totalCards: z.number().int().nonnegative(),
    }),
  ),
});

export const reportThroughputResponseSchema = z.object({ throughput: reportThroughputSchema });

export type ReportRangeQuery = z.infer<typeof reportRangeQuerySchema>;
export type BurndownQuery = z.infer<typeof burndownQuerySchema>;
