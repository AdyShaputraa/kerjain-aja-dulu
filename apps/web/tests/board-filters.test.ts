import { describe, expect, it } from "vitest";

import {
  boardFilterKey,
  filtersToSearchParams,
  hasActiveBoardFilters,
  parseBoardFilters,
  setDueFilter,
  setSingleFilter,
} from "@/lib/board/filters";

describe("board filter URL state", () => {
  it("parses, deduplicates, and sorts filter query parameters", () => {
    const filters = parseBoardFilters(new URLSearchParams("assignee=b,a,b&label=l1&due=week"));

    expect(filters).toEqual({ assignee: ["a", "b"], label: ["l1"], due: "week" });
    expect(hasActiveBoardFilters(filters)).toBe(true);
  });

  it("ignores unknown due values and treats empty parameters as inactive", () => {
    const filters = parseBoardFilters(new URLSearchParams("assignee=&label=&due=later"));

    expect(filters).toEqual({ assignee: [], label: [] });
    expect(hasActiveBoardFilters(filters)).toBe(false);
  });

  it("round-trips filters through the URL", () => {
    const filters = { assignee: ["a", "b"], label: ["l1"], due: "today" as const };
    const params = filtersToSearchParams(filters);

    expect(params.toString()).toBe("assignee=a%2Cb&label=l1&due=today");
    expect(parseBoardFilters(params)).toEqual(filters);
  });

  it("produces stable keys and updates one filter at a time", () => {
    const base = { assignee: [], label: [], due: undefined };

    expect(boardFilterKey({ ...base, assignee: ["b", "a"] })).toBe(
      boardFilterKey({ ...base, assignee: ["a", "b"] }),
    );
    expect(setSingleFilter(base, "assignee", "user-1")).toEqual({
      ...base,
      assignee: ["user-1"],
    });
    expect(setDueFilter(base, "overdue")).toEqual({ ...base, due: "overdue" });
    expect(setDueFilter({ ...base, due: "today" }, null).due).toBeUndefined();
  });
});
