export const BOARD_FILTER_DUE_VALUES = ["overdue", "today", "week", "none"] as const;

export type BoardFilterDue = (typeof BOARD_FILTER_DUE_VALUES)[number];
export type BoardCustomFilters = Record<string, string>;

export interface BoardSnapshotFilters {
  assignee: string[];
  label: string[];
  due?: BoardFilterDue;
  custom: BoardCustomFilters;
}

export const EMPTY_BOARD_FILTERS: BoardSnapshotFilters = {
  assignee: [],
  label: [],
  custom: {},
};

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))].sort();
}

function isDue(value: string | null): value is BoardFilterDue {
  return value !== null && (BOARD_FILTER_DUE_VALUES as readonly string[]).includes(value);
}

function parseCustomFilters(value: string | null): BoardCustomFilters {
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

  const filters: BoardCustomFilters = {};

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

export function sortedCustomFilters(filters: BoardCustomFilters): Array<[string, string]> {
  return Object.entries(filters).sort(([left], [right]) => left.localeCompare(right));
}

export function parseBoardFilters(searchParams: URLSearchParams): BoardSnapshotFilters {
  const assignee = unique((searchParams.get("assignee") ?? "").split(","));
  const label = unique((searchParams.get("label") ?? "").split(","));
  const due = searchParams.get("due");

  return {
    assignee,
    label,
    ...(isDue(due) ? { due } : {}),
    custom: parseCustomFilters(searchParams.get("cf")),
  };
}

export function hasActiveBoardFilters(filters: BoardSnapshotFilters): boolean {
  return (
    filters.assignee.length > 0 ||
    filters.label.length > 0 ||
    filters.due !== undefined ||
    Object.keys(filters.custom).length > 0
  );
}

export function boardFilterKey(filters: BoardSnapshotFilters): string {
  return [
    unique(filters.assignee).join(","),
    unique(filters.label).join(","),
    filters.due ?? "",
    JSON.stringify(sortedCustomFilters(filters.custom)),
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

  if (Object.keys(filters.custom).length > 0) {
    params.set("cf", JSON.stringify(Object.fromEntries(sortedCustomFilters(filters.custom))));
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

export function setCustomFilter(
  filters: BoardSnapshotFilters,
  key: string,
  value: string | null,
): BoardSnapshotFilters {
  const next = { ...filters.custom };

  if (value !== null && value.trim().length > 0) {
    next[key] = value.trim();
  } else {
    delete next[key];
  }

  return { ...filters, custom: next };
}
