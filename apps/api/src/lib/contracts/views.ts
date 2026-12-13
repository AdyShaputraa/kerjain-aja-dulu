import { z } from "../zod.js";

import { cardAssigneeSchema } from "./card-details.js";
import { cardTypeSchema } from "./cards.js";
import { cardCustomFieldEntrySchema, customFieldSchema } from "./custom-fields.js";
import { labelSchema } from "./labels.js";
import { projectAccessMemberSchema } from "./projects.js";

export const VIEW_SORT_FIELDS = ["title", "due_date", "assignee", "status", "updated_at"] as const;
export const VIEW_SORT_DIRECTIONS = ["asc", "desc"] as const;
export const VIEW_DUE_VALUES = ["overdue", "today", "week", "none"] as const;
export const VIEW_PAGE_SIZE_DEFAULT = 50;
export const VIEW_PAGE_SIZE_MAX = 100;
export const VIEW_CALENDAR_MAX_DAYS = 366;

export const viewSortFieldSchema = z.enum(VIEW_SORT_FIELDS);
export const viewSortDirectionSchema = z.enum(VIEW_SORT_DIRECTIONS);
export const viewDueSchema = z.enum(VIEW_DUE_VALUES);

export const viewTimezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, "Use a valid IANA timezone, for example Asia/Jakarta.");

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());

    return true;
  } catch {
    return false;
  }
}

const csvUuidSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === "") {
      return undefined;
    }

    return Array.isArray(value) ? value : String(value).split(",").filter(Boolean);
  },
  z
    .array(z.uuid("Filter ids must be valid UUIDs."))
    .max(10, "Use at most 10 filter ids.")
    .optional(),
);

export const viewCustomFilterQuerySchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === "") {
      return undefined;
    }

    if (typeof value !== "string") {
      return value;
    }

    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  },
  z
    .record(z.string().min(1).max(64), z.string().max(200))
    .refine((value) => Object.keys(value).length <= 20, {
      message: "Use at most 20 custom field filters.",
    })
    .optional(),
);

export const viewFilterQuerySchema = z.object({
  assignee: csvUuidSchema,
  label: csvUuidSchema,
  due: viewDueSchema.optional(),
  custom: viewCustomFilterQuerySchema,
});

export const viewListQuerySchema = viewFilterQuerySchema
  .extend({
    sort: viewSortFieldSchema.default("updated_at"),
    direction: viewSortDirectionSchema.default("desc"),
    limit: z.coerce.number().int().min(1).max(VIEW_PAGE_SIZE_MAX).default(VIEW_PAGE_SIZE_DEFAULT),
    cursor: z.string().min(1).max(256).optional(),
    timezone: viewTimezoneSchema.optional(),
  })
  .strict();

function dayNumber(value: string): number {
  const [year, month, day] = value.split("-").map(Number);

  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

export const viewCalendarQuerySchema = viewFilterQuerySchema
  .extend({
    from: z.iso.date("from must use YYYY-MM-DD."),
    to: z.iso.date("to must use YYYY-MM-DD."),
    timezone: viewTimezoneSchema.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const from = dayNumber(value.from);
    const to = dayNumber(value.to);

    if (to < from) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "to must be on or after from.",
      });

      return;
    }

    if ((to - from) / (24 * 60 * 60 * 1000) > VIEW_CALENDAR_MAX_DAYS) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: `The calendar range cannot exceed ${VIEW_CALENDAR_MAX_DAYS} days.`,
      });
    }
  });

export const viewFilterMetadataResponseSchema = z.object({
  members: z.array(projectAccessMemberSchema),
  labels: z.array(labelSchema),
  customFields: z.array(customFieldSchema),
});

export const viewCardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  boardId: z.uuid(),
  boardName: z.string(),
  listId: z.uuid(),
  listName: z.string(),
  type: cardTypeSchema,
  dueDate: z.string().nullable(),
  completedAt: z.string().nullable(),
  updatedAt: z.string(),
  assignees: z.array(cardAssigneeSchema),
  labels: z.array(labelSchema),
  customFields: z.array(cardCustomFieldEntrySchema),
});

export const viewListResponseSchema = z.object({
  cards: z.array(viewCardSchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative(),
  sort: viewSortFieldSchema,
  direction: viewSortDirectionSchema,
});

export const viewCalendarDaySchema = z.object({
  date: z.iso.date(),
  cards: z.array(viewCardSchema),
});

export const viewCalendarResponseSchema = z.object({
  timezone: z.string(),
  from: z.iso.date(),
  to: z.iso.date(),
  days: z.array(viewCalendarDaySchema),
});

export type ViewSortField = (typeof VIEW_SORT_FIELDS)[number];
export type ViewSortDirection = (typeof VIEW_SORT_DIRECTIONS)[number];
export type ViewDue = (typeof VIEW_DUE_VALUES)[number];
export type ViewListQuery = z.infer<typeof viewListQuerySchema>;
export type ViewCalendarQuery = z.infer<typeof viewCalendarQuerySchema>;
