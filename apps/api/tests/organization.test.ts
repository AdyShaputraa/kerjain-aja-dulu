import { describe, expect, it } from "vitest";

import {
  normalizeEmailDomains,
  normalizeSlug,
} from "../src/modules/organizations/organization.service";

describe("organization service", () => {
  it("normalizes organization slugs", () => {
    expect(normalizeSlug("  Kerjain Aja Dulu  ")).toBe("kerjain-aja-dulu");
    expect(normalizeSlug("ACME, Inc.")).toBe("acme-inc");
    expect(normalizeSlug("--already--normalized--")).toBe("already-normalized");
  });

  it("normalizes, deduplicates, and filters email domains", () => {
    expect(normalizeEmailDomains(["Example.com", " example.com ", "", "internal.co.id"])).toEqual([
      "example.com",
      "internal.co.id",
    ]);
  });
});
