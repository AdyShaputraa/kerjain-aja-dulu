import { describe, expect, it, vi } from "vitest";

import {
  createSearchService,
  decodeSearchCursor,
  encodeSearchCursor,
} from "../src/modules/search/search.service";

import type { SearchRepository, SearchRow } from "../src/modules/search/search.repository";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const updatedAt = new Date("2026-12-13T08:00:00.000Z");

function row(overrides: Partial<SearchRow> = {}): SearchRow {
  return {
    id: "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    type: "project",
    title: "Roadmap",
    description: "Quarterly plan",
    projectId: "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    projectName: "Roadmap",
    boardId: null,
    boardName: null,
    rank: 0.9,
    updatedAt,
    ...overrides,
  };
}

function repository(rows: SearchRow[] = [row()]): SearchRepository {
  return { search: vi.fn(async () => rows) };
}

describe("search service", () => {
  it("maps ranked rows and passes the filter to the repository", async () => {
    const repo = repository();
    const service = createSearchService({ repository: repo });

    const page = await service.search(tenant, { q: "road", type: "all", limit: 20 });

    expect(repo.search).toHaveBeenCalledWith(tenant, "road", {
      type: "all",
      limit: 20,
      cursor: undefined,
    });
    expect(page.results[0]).toEqual({
      id: row().id,
      type: "project",
      title: "Roadmap",
      description: "Quarterly plan",
      projectId: row().projectId,
      projectName: "Roadmap",
      boardId: null,
      boardName: null,
      updatedAt: updatedAt.toISOString(),
    });
    expect(page.nextCursor).toBeNull();
  });

  it("paginates by rank and id", async () => {
    const repo = repository([
      row({ rank: 0.9 }),
      row({ id: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", rank: 0.5 }),
    ]);
    const service = createSearchService({ repository: repo });

    const page = await service.search(tenant, { q: "road", type: "card", limit: 1 });

    expect(page.results).toHaveLength(1);
    expect(page.nextCursor).not.toBeNull();
    expect(decodeSearchCursor(page.nextCursor ?? undefined)).toEqual({
      rank: 0.9,
      updatedAt,
      id: row().id,
    });
  });

  it("round-trips a cursor and rejects malformed values", async () => {
    const cursor = { rank: 0.25, updatedAt, id: row().id };

    expect(decodeSearchCursor(encodeSearchCursor(cursor))).toEqual(cursor);
    expect(() => decodeSearchCursor("not-a-cursor")).toThrow();
    expect(() => decodeSearchCursor(Buffer.from("x|bad").toString("base64url"))).toThrow();

    const service = createSearchService({ repository: repository() });

    await expect(
      service.search(tenant, { q: "road", type: "all", limit: 20, cursor: "invalid" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURSOR" });
  });
});
