import { describe, expect, it } from "vitest";

import { applyMention, findMentionQuery } from "@/lib/mentions";

describe("mention helpers", () => {
  it("finds a mention token at the caret", () => {
    expect(findMentionQuery("Hello @an", 9)).toEqual({ start: 6, query: "an" });
    expect(findMentionQuery("Hello (@vi", 10)).toEqual({ start: 7, query: "vi" });
    expect(findMentionQuery("@", 1)).toEqual({ start: 0, query: "" });
  });

  it("does not trigger inside an email address", () => {
    expect(findMentionQuery("mail me at team@exa", 20)).toBeNull();
  });

  it("replaces the active token with the selected member", () => {
    expect(applyMention("Hello @an", 9, { start: 6, query: "an" }, "Andi Wijaya")).toEqual({
      value: "Hello @Andi Wijaya ",
      caret: 19,
    });
  });

  it("normalizes whitespace in display names", () => {
    expect(applyMention("Hi @", 4, { start: 3, query: "" }, "  Andi\nWijaya  ")).toEqual({
      value: "Hi @Andi Wijaya ",
      caret: 16,
    });
  });
});
