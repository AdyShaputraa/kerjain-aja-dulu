import { z } from "../zod.js";

export const SEARCH_TYPES = ["all", "project", "board", "card"] as const;
export const SEARCH_RESULT_TYPES = ["project", "board", "card"] as const;
export const SEARCH_LIMIT_MAX = 50;
export const SEARCH_LIMIT_DEFAULT = 20;
export const SEARCH_QUERY_MIN = 2;
export const SEARCH_QUERY_MAX = 100;

export type SearchType = (typeof SEARCH_TYPES)[number];
export type SearchResultType = (typeof SEARCH_RESULT_TYPES)[number];

export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(SEARCH_QUERY_MIN, `Search for at least ${SEARCH_QUERY_MIN} characters.`)
    .max(SEARCH_QUERY_MAX, `Search for at most ${SEARCH_QUERY_MAX} characters.`),
  type: z.enum(SEARCH_TYPES).default("all"),
  limit: z.coerce.number().int().min(1).max(SEARCH_LIMIT_MAX).default(SEARCH_LIMIT_DEFAULT),
  cursor: z.string().min(1).max(512).optional(),
});

export const searchResultSchema = z.object({
  id: z.uuid(),
  type: z.enum(SEARCH_RESULT_TYPES),
  title: z.string(),
  description: z.string().nullable(),
  projectId: z.uuid(),
  projectName: z.string(),
  boardId: z.uuid().nullable(),
  boardName: z.string().nullable(),
  updatedAt: z.string(),
});

export const searchResponseSchema = z.object({
  results: z.array(searchResultSchema),
  nextCursor: z.string().nullable(),
});

export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type SearchResult = z.infer<typeof searchResultSchema>;
