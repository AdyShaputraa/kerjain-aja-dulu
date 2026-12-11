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

  it("creates and finds a user", async () => {
    const { prisma } = await import("../src/lib/prisma");
    const { createUser, findUserByEmail } = await import("../src/modules/auth/auth.repository");
    const { hashPassword } = await import("../src/modules/auth/password.service");
    const email = `integration-${Date.now()}@example.com`;
    const passwordHash = await hashPassword("correct horse battery staple");

    try {
      const user = await createUser({
        email: email.toUpperCase(),
        name: "Integration User",
        passwordHash,
      });
      const found = await findUserByEmail(email);

      expect(found?.id).toBe(user.id);
      expect(found?.email).toBe(email);
    } finally {
      await prisma.user.deleteMany({ where: { email } });
      await prisma.$disconnect();
    }
  });
});
