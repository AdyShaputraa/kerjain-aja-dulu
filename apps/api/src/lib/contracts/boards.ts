import { z } from "../zod.js";

export const BOARD_NAME_MAX = 100;
export const BOARD_DESCRIPTION_MAX = 1000;
export const BOARD_BACKGROUND_PRESETS = [
  "ocean",
  "sunset",
  "forest",
  "plum",
  "slate",
  "sand",
] as const;

export const boardNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(BOARD_NAME_MAX, `Name must be at most ${BOARD_NAME_MAX} characters.`);

export const boardDescriptionSchema = z
  .string()
  .trim()
  .max(BOARD_DESCRIPTION_MAX, `Description must be at most ${BOARD_DESCRIPTION_MAX} characters.`)
  .nullable();

export const boardBackgroundPresetSchema = z.enum(BOARD_BACKGROUND_PRESETS);

export const boardSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  backgroundPreset: boardBackgroundPresetSchema,
  archivedAt: z.string().nullable(),
  isFavorite: z.boolean(),
  createdById: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const boardResponseSchema = z.object({
  board: boardSchema,
});

export const boardListResponseSchema = z.object({
  boards: z.array(boardSchema),
});

export const projectParamsSchema = z.object({
  projectId: z.uuid("Project id must be a valid UUID."),
});

export const boardParamsSchema = z.object({
  boardId: z.uuid("Board id must be a valid UUID."),
});

export const createBoardRequestSchema = z.object({
  name: boardNameSchema,
  description: boardDescriptionSchema.optional(),
  backgroundPreset: boardBackgroundPresetSchema.default("ocean"),
});

export const updateBoardRequestSchema = z
  .object({
    name: boardNameSchema.optional(),
    description: boardDescriptionSchema.optional(),
    backgroundPreset: boardBackgroundPresetSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one board field to update.",
  });

export const archiveBoardRequestSchema = z.object({
  archived: z.boolean().default(true),
});

export const favoriteBoardRequestSchema = z.object({
  favorite: z.boolean(),
});

export const listBoardsQuerySchema = z.object({
  archived: z.enum(["true", "false", "all"]).default("false"),
  favorite: z.enum(["true", "false"]).optional(),
});

export const BOARD_FILTER_DUE_VALUES = ["overdue", "today", "week", "none"] as const;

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

export const customFieldFilterQuerySchema = z.preprocess(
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

export const boardSnapshotQuerySchema = z.object({
  assignee: csvUuidSchema,
  label: csvUuidSchema,
  due: z.enum(BOARD_FILTER_DUE_VALUES).optional(),
  cf: customFieldFilterQuerySchema,
});

export type BoardFilterDue = (typeof BOARD_FILTER_DUE_VALUES)[number];
export type BoardSnapshotQuery = z.infer<typeof boardSnapshotQuerySchema>;

export const snapshotListSchema = z.object({
  id: z.uuid(),
  boardId: z.uuid(),
  name: z.string(),
  position: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const snapshotCardSchema = z.object({
  id: z.uuid(),
  boardId: z.uuid(),
  listId: z.uuid(),
  sprintId: z.uuid().nullable(),
  type: z.enum(["task", "bug", "story"]),
  title: z.string(),
  position: z.string(),
  backlogRank: z.string().nullable(),
  dueDate: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const boardSnapshotSchema = z.object({
  board: boardSchema,
  lists: z.array(snapshotListSchema),
  cards: z.array(snapshotCardSchema),
  version: z.string(),
});

export const boardSnapshotResponseSchema = z.object({
  snapshot: boardSnapshotSchema,
});

export type BoardBackgroundPreset = (typeof BOARD_BACKGROUND_PRESETS)[number];
export type CreateBoardRequest = z.infer<typeof createBoardRequestSchema>;
export type UpdateBoardRequest = z.infer<typeof updateBoardRequestSchema>;
export type FavoriteBoardRequest = z.infer<typeof favoriteBoardRequestSchema>;
