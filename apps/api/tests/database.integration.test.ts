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

  it("ensures an organization idempotently", async () => {
    const { prisma } = await import("../src/lib/prisma");
    const { ensureOrganization } =
      await import("../src/modules/organizations/organization.repository");
    const slug = `integration-org-${Date.now()}`;

    try {
      const first = await ensureOrganization({
        name: "Integration Org",
        slug,
        allowedEmailDomains: ["Example.com"],
      });
      const second = await ensureOrganization({
        name: "Integration Org Updated",
        slug,
        allowedEmailDomains: ["example.com", "example.com"],
      });

      expect(second.id).toBe(first.id);
      expect(second.name).toBe("Integration Org Updated");
      expect(second.allowedEmailDomains).toEqual(["example.com"]);
    } finally {
      await prisma.organization.deleteMany({ where: { slug } });
      await prisma.$disconnect();
    }
  });

  it("ensures a membership idempotently", async () => {
    const { prisma } = await import("../src/lib/prisma");
    const { createUser } = await import("../src/modules/auth/auth.repository");
    const { ensureOrganization } =
      await import("../src/modules/organizations/organization.repository");
    const { countActiveOwners, ensureMembership } =
      await import("../src/modules/memberships/membership.repository");
    const suffix = Date.now();
    const organization = await ensureOrganization({
      name: "Membership Org",
      slug: `membership-org-${suffix}`,
    });
    const user = await createUser({
      email: `membership-${suffix}@example.com`,
      name: "Membership Owner",
    });

    try {
      const first = await ensureMembership({
        organizationId: organization.id,
        userId: user.id,
        role: "owner",
      });
      const second = await ensureMembership({
        organizationId: organization.id,
        userId: user.id,
        role: "owner",
      });

      expect(second.id).toBe(first.id);
      await expect(countActiveOwners(organization.id)).resolves.toBe(1);
    } finally {
      await prisma.membership.deleteMany({ where: { organizationId: organization.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
      await prisma.organization.deleteMany({ where: { id: organization.id } });
      await prisma.$disconnect();
    }
  });
});
