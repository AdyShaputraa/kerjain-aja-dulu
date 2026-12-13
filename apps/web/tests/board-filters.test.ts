import { describe, expect, it } from "vitest";

import {
  boardFilterKey,
  EMPTY_BOARD_FILTERS,
  filtersToSearchParams,
  hasActiveBoardFilters,
  parseBoardFilters,
  setCustomFilter,
  setDueFilter,
  setSingleFilter,
} from "@/lib/board/filters";

describe("board filter URL state", () => {
  it("parses, deduplicates, and sorts filter query parameters", () => {
    const filters = parseBoardFilters(new URLSearchParams("assignee=b,a,b&label=l1&due=week"));

    expect(filters).toEqual({
      assignee: ["a", "b"],
      label: ["l1"],
      due: "week",
      custom: {},
    });
    expect(hasActiveBoardFilters(filters)).toBe(true);
  });

  it("ignores unknown due values and treats empty parameters as inactive", () => {
    const filters = parseBoardFilters(new URLSearchParams("assignee=&label=&due=later"));

    expect(filters).toEqual({ assignee: [], label: [], custom: {} });
    expect(hasActiveBoardFilters(filters)).toBe(false);
  });

  it("round-trips filters through the URL", () => {
    const filters = {
      assignee: ["a", "b"],
      label: ["l1"],
      due: "today" as const,
      custom: { priority: "High" },
    };
    const params = filtersToSearchParams(filters);

    expect(params.get("assignee")).toBe("a,b");
    expect(params.get("label")).toBe("l1");
    expect(params.get("due")).toBe("today");
    expect(params.get("cf")).toBe('{"priority":"High"}');
    expect(parseBoardFilters(params)).toEqual(filters);
  });

  it("parses custom field filters and ignores malformed JSON", () => {
    const parsed = parseBoardFilters(
      new URLSearchParams('cf={"priority":"High","estimate":"5","empty":"  "}'),
    );

    expect(parsed.custom).toEqual({ priority: "High", estimate: "5" });
    expect(hasActiveBoardFilters(parsed)).toBe(true);

    expect(parseBoardFilters(new URLSearchParams('cf={"priority":5}')).custom).toEqual({});
    expect(parseBoardFilters(new URLSearchParams("cf=not-json")).custom).toEqual({});
    expect(parseBoardFilters(new URLSearchParams('cf={"priority":"High"}')).custom).toEqual({
      priority: "High",
    });
  });

  it("produces stable keys and updates one filter at a time", () => {
    const base = EMPTY_BOARD_FILTERS;

    expect(boardFilterKey({ ...base, assignee: ["b", "a"] })).toBe(
      boardFilterKey({ ...base, assignee: ["a", "b"] }),
    );
    expect(boardFilterKey({ ...base, custom: { b: "2", a: "1" } })).toBe(
      boardFilterKey({ ...base, custom: { a: "1", b: "2" } }),
    );
    expect(setSingleFilter(base, "assignee", "user-1")).toEqual({
      ...base,
      assignee: ["user-1"],
    });
    expect(setDueFilter(base, "overdue")).toEqual({ ...base, due: "overdue" });
    expect(setDueFilter({ ...base, due: "today" }, null).due).toBeUndefined();
    expect(setCustomFilter(base, "priority", "High")).toEqual({
      ...base,
      custom: { priority: "High" },
    });
    expect(setCustomFilter({ ...base, custom: { priority: "High" } }, "priority", null)).toEqual(
      base,
    );
  });
});
