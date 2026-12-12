import { z } from "../zod.js";

export const LIST_NAME_MAX = 80;

export const listNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(LIST_NAME_MAX, `Name must be at most ${LIST_NAME_MAX} characters.`);

export const listSchema = z.object({
  id: z.uuid(),
  boardId: z.uuid(),
  name: z.string(),
  position: z.string(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const listResponseSchema = z.object({
  list: listSchema,
});

export const listCollectionResponseSchema = z.object({
  lists: z.array(listSchema),
});

export const boardParamsSchema = z.object({
  boardId: z.uuid("Board id must be a valid UUID."),
});

export const listParamsSchema = z.object({
  listId: z.uuid("List id must be a valid UUID."),
});

export const createListRequestSchema = z.object({
  name: listNameSchema,
});

export const updateListRequestSchema = z.object({
  name: listNameSchema,
});

export const moveListRequestSchema = z.object({
  beforeId: z.uuid("beforeId must be a valid UUID.").nullish(),
  afterId: z.uuid("afterId must be a valid UUID.").nullish(),
});

export type CreateListRequest = z.infer<typeof createListRequestSchema>;
export type UpdateListRequest = z.infer<typeof updateListRequestSchema>;
export type MoveListRequest = z.infer<typeof moveListRequestSchema>;
