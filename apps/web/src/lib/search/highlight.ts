export interface HighlightSegment {
  text: string;
  match: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const terms = [
    ...new Set(
      query
        .trim()
        .split(/\s+/)
        .filter((term) => term.length >= 2)
        .map((term) => term.toLowerCase()),
    ),
  ];

  if (terms.length === 0) {
    return [{ text, match: false }];
  }

  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");

  return text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, match: terms.includes(part.toLowerCase()) }));
}

export function searchResultHref(result: {
  type: "project" | "board" | "card";
  projectId: string;
  boardId: string | null;
}): string {
  if (result.type === "project") {
    return `/projects/${result.projectId}`;
  }

  return result.boardId ? `/boards/${result.boardId}` : `/projects/${result.projectId}`;
}
