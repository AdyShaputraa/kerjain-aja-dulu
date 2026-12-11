import { describe, expect, it } from "vitest";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("database integration", () => {
  it("queries the system settings table", async () => {
    const { prisma } = await import("../src/lib/prisma");
    const { countSystemSettings } = await import("../src/modules/system/system.repository");

    try {
      await expect(countSystemSettings()).resolves.toBeGreaterThanOrEqual(0);
    } finally {
      await prisma.$disconnect();
    }
  });
});
