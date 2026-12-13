import type {
  ViewDue,
  ViewQueryFilters,
  ViewSortDirection,
  ViewSortField,
} from "@/lib/api/workspace";

import {
  BOARD_FILTER_DUE_VALUES,
  sortedCustomFilters,
  type BoardFilterDue,
} from "@/lib/board/filters";

export { sortedCustomFilters } from "@/lib/board/filters";

export const VIEW_SORT_FIELDS: readonly ViewSortField[] = [
  "title",
  "due_date",
  "assignee",
  "status",
  "updated_at",
];

export interface ViewFilters extends ViewQueryFilters {
  due?: ViewDue;
}

export const EMPTY_VIEW_FILTERS: ViewFilters = {
  assignee: [],
  label: [],
  custom: {},
};

export interface ViewSortState {
  sort: ViewSortField;
  direction: ViewSortDirection;
}

export const DEFAULT_VIEW_SORT: ViewSortState = {
  sort: "updated_at",
  direction: "desc",
};

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))].sort();
}

function isDue(value: string | null): value is ViewDue {
  return value !== null && (BOARD_FILTER_DUE_VALUES as readonly string[]).includes(value);
}

function parseCustomFilters(value: string | null): Record<string, string> {
  if (value === null || value.length === 0) {
    return {};
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    return {};
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {};
  }

  const filters: Record<string, string> = {};

  for (const [key, entry] of Object.entries(parsed)) {
    if (key.length === 0 || typeof entry !== "string") {
      continue;
    }

    const trimmed = entry.trim();

    if (trimmed.length > 0) {
      filters[key] = trimmed;
    }
  }

  return filters;
}

export function parseViewFilters(searchParams: URLSearchParams): ViewFilters {
  const due = searchParams.get("due");

  return {
    assignee: unique((searchParams.get("assignee") ?? "").split(",")),
    label: unique((searchParams.get("label") ?? "").split(",")),
    ...(isDue(due) ? { due } : {}),
    custom: parseCustomFilters(searchParams.get("custom")),
  };
}

export function hasActiveViewFilters(filters: ViewFilters): boolean {
  return (
    filters.assignee.length > 0 ||
    filters.label.length > 0 ||
    filters.due !== undefined ||
    Object.keys(filters.custom).length > 0
  );
}

export function viewFilterKey(filters: ViewFilters): string {
  return [
    unique(filters.assignee).join(","),
    unique(filters.label).join(","),
    filters.due ?? "",
    JSON.stringify(sortedCustomFilters(filters.custom)),
  ].join("|");
}

export function filtersToSearchParams(filters: ViewFilters): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.assignee.length > 0) {
    params.set("assignee", unique(filters.assignee).join(","));
  }

  if (filters.label.length > 0) {
    params.set("label", unique(filters.label).join(","));
  }

  if (filters.due !== undefined) {
    params.set("due", filters.due);
  }

  if (Object.keys(filters.custom).length > 0) {
    params.set("custom", JSON.stringify(Object.fromEntries(sortedCustomFilters(filters.custom))));
  }

  return params;
}

export function setViewSingleFilter(
  filters: ViewFilters,
  key: "assignee" | "label",
  value: string | null,
): ViewFilters {
  return {
    ...filters,
    [key]: value ? [value] : [],
  };
}

export function setViewDueFilter(filters: ViewFilters, due: BoardFilterDue | null): ViewFilters {
  return {
    ...filters,
    ...(due ? { due } : { due: undefined }),
  };
}

export function setViewCustomFilter(
  filters: ViewFilters,
  key: string,
  value: string | null,
): ViewFilters {
  const next = { ...filters.custom };

  if (value !== null && value.trim().length > 0) {
    next[key] = value.trim();
  } else {
    delete next[key];
  }

  return { ...filters, custom: next };
}

export function isViewSortField(value: string | null): value is ViewSortField {
  return value !== null && (VIEW_SORT_FIELDS as readonly string[]).includes(value);
}

export function parseViewSort(searchParams: URLSearchParams): ViewSortState {
  const sort = searchParams.get("sort");
  const direction = searchParams.get("dir");

  return {
    sort: isViewSortField(sort) ? sort : DEFAULT_VIEW_SORT.sort,
    direction:
      direction === "asc" || direction === "desc" ? direction : DEFAULT_VIEW_SORT.direction,
  };
}

export function viewSortKey(state: ViewSortState): string {
  return `${state.sort}:${state.direction}`;
}

export function viewSortToSearchParams(state: ViewSortState): URLSearchParams {
  return new URLSearchParams({ sort: state.sort, dir: state.direction });
}
