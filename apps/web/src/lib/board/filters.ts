export const BOARD_FILTER_DUE_VALUES = ["overdue", "today", "week", "none"] as const;

export type BoardFilterDue = (typeof BOARD_FILTER_DUE_VALUES)[number];

export interface BoardSnapshotFilters {
  assignee: string[];
  label: string[];
  due?: BoardFilterDue;
}

export const EMPTY_BOARD_FILTERS: BoardSnapshotFilters = { assignee: [], label: [] };

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))].sort();
}

function isDue(value: string | null): value is BoardFilterDue {
  return value !== null && (BOARD_FILTER_DUE_VALUES as readonly string[]).includes(value);
}

export function parseBoardFilters(searchParams: URLSearchParams): BoardSnapshotFilters {
  const assignee = unique((searchParams.get("assignee") ?? "").split(","));
  const label = unique((searchParams.get("label") ?? "").split(","));
  const due = searchParams.get("due");

  return {
    assignee,
    label,
    ...(isDue(due) ? { due } : {}),
  };
}

export function hasActiveBoardFilters(filters: BoardSnapshotFilters): boolean {
  return filters.assignee.length > 0 || filters.label.length > 0 || filters.due !== undefined;
}

export function boardFilterKey(filters: BoardSnapshotFilters): string {
  return [
    unique(filters.assignee).join(","),
    unique(filters.label).join(","),
    filters.due ?? "",
  ].join("|");
}

export function filtersToSearchParams(filters: BoardSnapshotFilters): URLSearchParams {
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

  return params;
}

export function setSingleFilter(
  filters: BoardSnapshotFilters,
  key: "assignee" | "label",
  value: string | null,
): BoardSnapshotFilters {
  return {
    ...filters,
    [key]: value ? [value] : [],
  };
}

export function setDueFilter(
  filters: BoardSnapshotFilters,
  due: BoardFilterDue | null,
): BoardSnapshotFilters {
  return {
    ...filters,
    ...(due ? { due } : { due: undefined }),
  };
}
