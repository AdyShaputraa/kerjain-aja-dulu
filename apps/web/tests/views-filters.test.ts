import { describe, expect, it } from "vitest";

import {
  EMPTY_VIEW_FILTERS,
  filtersToSearchParams,
  hasActiveViewFilters,
  parseViewFilters,
  parseViewSort,
  setViewCustomFilter,
  setViewDueFilter,
  setViewSingleFilter,
  viewFilterKey,
  viewSortKey,
  viewSortToSearchParams,
} from "@/lib/views/filters";

describe("shared view filter URL state", () => {
  it("parses and normalizes shared filters", () => {
    const filters = parseViewFilters(
      new URLSearchParams(
        'assignee=b,a,b&label=l1&due=week&custom={"priority":"High","estimate":"5"}',
      ),
    );

    expect(filters).toEqual({
      assignee: ["a", "b"],
      label: ["l1"],
      due: "week",
      custom: { priority: "High", estimate: "5" },
    });
    expect(hasActiveViewFilters(filters)).toBe(true);
  });

  it("ignores malformed custom filters and unknown due values", () => {
    const filters = parseViewFilters(
      new URLSearchParams('assignee=&label=&due=later&custom={"priority":5}'),
    );

    expect(filters).toEqual({ assignee: [], label: [], custom: {} });
    expect(hasActiveViewFilters(filters)).toBe(false);
  });

  it("round-trips filters through the URL with deterministic ordering", () => {
    const filters = {
      assignee: ["b", "a"],
      label: ["l1"],
      due: "today" as const,
      custom: { zeta: "2", alpha: "1" },
    };
    const params = filtersToSearchParams(filters);

    expect(params.get("assignee")).toBe("a,b");
    expect(params.get("custom")).toBe('{"alpha":"1","zeta":"2"}');
    expect(parseViewFilters(params)).toEqual({
      ...filters,
      assignee: ["a", "b"],
    });
    expect(viewFilterKey({ ...filters, custom: { alpha: "1", zeta: "2" } })).toBe(
      viewFilterKey(filters),
    );
  });

  it("updates one filter at a time", () => {
    expect(setViewSingleFilter(EMPTY_VIEW_FILTERS, "assignee", "user-1")).toEqual({
      ...EMPTY_VIEW_FILTERS,
      assignee: ["user-1"],
    });
    expect(setViewDueFilter(EMPTY_VIEW_FILTERS, "overdue")).toEqual({
      ...EMPTY_VIEW_FILTERS,
      due: "overdue",
    });
    expect(setViewCustomFilter(EMPTY_VIEW_FILTERS, "priority", "High")).toEqual({
      ...EMPTY_VIEW_FILTERS,
      custom: { priority: "High" },
    });
    expect(
      setViewCustomFilter(
        { ...EMPTY_VIEW_FILTERS, custom: { priority: "High" } },
        "priority",
        null,
      ),
    ).toEqual(EMPTY_VIEW_FILTERS);
  });

  it("parses and serializes the sort state", () => {
    expect(parseViewSort(new URLSearchParams("sort=title&dir=asc"))).toEqual({
      sort: "title",
      direction: "asc",
    });
    expect(parseViewSort(new URLSearchParams("sort=unknown&dir=sideways"))).toEqual({
      sort: "updated_at",
      direction: "desc",
    });
    expect(viewSortKey({ sort: "due_date", direction: "asc" })).toBe("due_date:asc");
    expect(viewSortToSearchParams({ sort: "status", direction: "desc" }).toString()).toBe(
      "sort=status&dir=desc",
    );
  });
});
