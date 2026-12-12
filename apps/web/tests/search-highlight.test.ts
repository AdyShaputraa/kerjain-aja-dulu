import { describe, expect, it } from "vitest";

import { highlightSegments, searchResultHref } from "@/lib/search/highlight";

describe("search highlighting", () => {
  it("marks matching terms case-insensitively", () => {
    expect(highlightSegments("Alpha Project", "alpha")).toEqual([
      { text: "Alpha", match: true },
      { text: " Project", match: false },
    ]);
  });

  it("highlights multiple and partial terms", () => {
    const segments = highlightSegments("Rencana Alpha", "renc alpha");

    expect(segments.filter((segment) => segment.match).map((segment) => segment.text)).toEqual([
      "Renc",
      "Alpha",
    ]);
  });

  it("returns the original text when the query is empty or short", () => {
    expect(highlightSegments("Alpha", "")).toEqual([{ text: "Alpha", match: false }]);
    expect(highlightSegments("Alpha", "a")).toEqual([{ text: "Alpha", match: false }]);
  });

  it("escapes regular expression characters", () => {
    expect(highlightSegments("Budget (Q1)", "(q1)")).toEqual([
      { text: "Budget ", match: false },
      { text: "(Q1)", match: true },
    ]);
  });

  it("builds navigation targets for each result type", () => {
    expect(searchResultHref({ type: "project", projectId: "p1", boardId: null })).toBe(
      "/projects/p1",
    );
    expect(searchResultHref({ type: "board", projectId: "p1", boardId: "b1" })).toBe("/boards/b1");
    expect(searchResultHref({ type: "card", projectId: "p1", boardId: "b1" })).toBe("/boards/b1");
    expect(searchResultHref({ type: "card", projectId: "p1", boardId: null })).toBe("/projects/p1");
  });
});
