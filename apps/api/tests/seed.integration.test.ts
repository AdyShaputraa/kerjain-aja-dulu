import { describe, expect, it } from "vitest";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("seed integration", () => {
  it("seeds the base organization idempotently", async () => {
    const { prisma } = await import("../src/lib/prisma");
    const { resetBaseOrganization, seedBaseOrganization } = await import("../scripts/seed-lib");
    const suffix = Date.now();
    const slug = `seed-org-${suffix}`;
    const ownerEmail = `seed-owner-${suffix}@example.com`;
    const input = {
      organizationName: "Seed Org",
      organizationSlug: slug,
      ownerEmail,
      ownerName: "Seed Owner",
      ownerPassword: "correct horse battery staple",
    };

    try {
      const first = await seedBaseOrganization(input);
      const second = await seedBaseOrganization(input);

      expect(second.organizationId).toBe(first.organizationId);
      expect(second.ownerId).toBe(first.ownerId);
      await expect(prisma.organization.count({ where: { slug } })).resolves.toBe(1);
      await expect(
        prisma.membership.count({ where: { organizationId: first.organizationId } }),
      ).resolves.toBe(1);

      const membership = await prisma.membership.findFirst({
        where: { organizationId: first.organizationId },
      });

      expect(membership?.role).toBe("owner");
    } finally {
      await resetBaseOrganization(slug);
      await prisma.user.deleteMany({ where: { email: ownerEmail } });
      await prisma.$disconnect();
    }
  });
});
