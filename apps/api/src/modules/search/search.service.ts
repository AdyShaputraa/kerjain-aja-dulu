import { AppError } from "../../lib/app-error.js";

import type { SearchQuery, SearchResult } from "../../lib/contracts/search.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { SearchCursor, SearchRepository } from "./search.repository.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface SearchPage {
  results: SearchResult[];
  nextCursor: string | null;
}

export interface SearchServiceDeps {
  repository: SearchRepository;
}

export interface SearchService {
  search(tenant: TenantContext, query: SearchQuery): Promise<SearchPage>;
}

function invalidCursor(): AppError {
  return new AppError(400, "Validation Error", "The search cursor is invalid.", {
    code: "INVALID_CURSOR",
    errors: [{ path: "cursor", message: "Use the cursor returned by the previous page." }],
  });
}

export function encodeSearchCursor(cursor: SearchCursor): string {
  return Buffer.from(`${cursor.rank}|${cursor.updatedAt.toISOString()}|${cursor.id}`).toString(
    "base64url",
  );
}

export function decodeSearchCursor(value: string | undefined): SearchCursor | undefined {
  if (value === undefined) {
    return undefined;
  }

  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");
    const parts = decoded.split("|");

    if (parts.length !== 3) {
      throw invalidCursor();
    }

    const [rawRank, rawUpdatedAt, id] = parts;
    const rank = Number(rawRank);
    const updatedAt = new Date(rawUpdatedAt ?? "");

    if (
      !Number.isFinite(rank) ||
      Number.isNaN(updatedAt.getTime()) ||
      typeof id !== "string" ||
      !UUID_PATTERN.test(id)
    ) {
      throw invalidCursor();
    }

    return { rank, updatedAt, id };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw invalidCursor();
  }
}

export function createSearchService(deps: SearchServiceDeps): SearchService {
  return {
    async search(tenant, query) {
      const rows = await deps.repository.search(tenant, query.q, {
        type: query.type,
        limit: query.limit,
        cursor: decodeSearchCursor(query.cursor),
      });
      const hasMore = rows.length > query.limit;
      const page = hasMore ? rows.slice(0, query.limit) : rows;
      const last = page.at(-1);

      return {
        results: page.map((row) => ({
          id: row.id,
          type: row.type,
          title: row.title,
          description: row.description,
          projectId: row.projectId,
          projectName: row.projectName,
          boardId: row.boardId,
          boardName: row.boardName,
          updatedAt: row.updatedAt.toISOString(),
        })),
        nextCursor:
          hasMore && last !== undefined
            ? encodeSearchCursor({
                rank: last.rank,
                updatedAt: last.updatedAt,
                id: last.id,
              })
            : null,
      };
    },
  };
}
