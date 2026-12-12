import { describe, expect, it } from "vitest";

import enMessages from "../messages/en.json";
import idMessages from "../messages/id.json";

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix];
  }

  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("messages", () => {
  it("keeps Indonesian and English keys in sync", () => {
    expect(flattenKeys(enMessages).sort()).toEqual(flattenKeys(idMessages).sort());
  });

  it("has no empty values", () => {
    for (const messages of [idMessages, enMessages]) {
      for (const key of flattenKeys(messages)) {
        const value = key.split(".").reduce<unknown>((current, part) => {
          if (typeof current !== "object" || current === null) {
            return undefined;
          }

          return (current as Record<string, unknown>)[part];
        }, messages);

        expect(value, key).toEqual(expect.any(String));
        expect(String(value).trim(), key).not.toBe("");
      }
    }
  });
});
