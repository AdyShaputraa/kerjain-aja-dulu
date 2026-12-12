import { authenticatedRequest } from "@/lib/api/workspace";

export type SearchType = "all" | "project" | "board" | "card";
export type SearchResultType = "project" | "board" | "card";

export interface SearchResult {
  id: string;
  type: SearchResultType;
  title: string;
  description: string | null;
  projectId: string;
  projectName: string;
  boardId: string | null;
  boardName: string | null;
  updatedAt: string;
}

export interface SearchPage {
  results: SearchResult[];
  nextCursor: string | null;
}

export interface FetchSearchInput {
  q: string;
  type?: SearchType;
  limit?: number;
  cursor?: string;
}

export function fetchSearch(organizationId: string, input: FetchSearchInput): Promise<SearchPage> {
  const params = new URLSearchParams({
    q: input.q,
    type: input.type ?? "all",
    limit: String(input.limit ?? 20),
  });

  if (input.cursor) {
    params.set("cursor", input.cursor);
  }

  return authenticatedRequest<SearchPage>(organizationId, `/api/v1/search?${params.toString()}`);
}
