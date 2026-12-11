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
    const { createTenantContext } = await import("../src/modules/tenancy/tenant-context");
    const suffix = Date.now();
    const organization = await ensureOrganization({
      name: "Membership Org",
      slug: `membership-org-${suffix}`,
    });
    const user = await createUser({
      email: `membership-${suffix}@example.com`,
      name: "Membership Owner",
    });
    const tenant = createTenantContext({ organizationId: organization.id });

    try {
      const first = await ensureMembership(tenant, {
        userId: user.id,
        role: "owner",
      });
      const second = await ensureMembership(tenant, {
        userId: user.id,
        role: "owner",
      });

      expect(second.id).toBe(first.id);
      await expect(countActiveOwners(tenant)).resolves.toBe(1);
    } finally {
      await prisma.membership.deleteMany({ where: { organizationId: organization.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
      await prisma.organization.deleteMany({ where: { id: organization.id } });
      await prisma.$disconnect();
    }
  });

  it("does not read or mutate membership from another organization", async () => {
    const { prisma } = await import("../src/lib/prisma");
    const { createUser } = await import("../src/modules/auth/auth.repository");
    const { ensureOrganization } =
      await import("../src/modules/organizations/organization.repository");
    const { deleteMembership, ensureMembership, findMembership, updateMembershipRole } =
      await import("../src/modules/memberships/membership.repository");
    const { createTenantContext } = await import("../src/modules/tenancy/tenant-context");
    const suffix = Date.now();
    const organizationA = await ensureOrganization({
      name: "Tenant A",
      slug: `tenant-a-${suffix}`,
    });
    const organizationB = await ensureOrganization({
      name: "Tenant B",
      slug: `tenant-b-${suffix}`,
    });
    const userA = await createUser({
      email: `tenant-a-${suffix}@example.com`,
      name: "Tenant A Owner",
    });
    const userB = await createUser({
      email: `tenant-b-${suffix}@example.com`,
      name: "Tenant B Owner",
    });
    const tenantA = createTenantContext({ organizationId: organizationA.id });
    const tenantB = createTenantContext({ organizationId: organizationB.id });

    try {
      await ensureMembership(tenantA, { userId: userA.id, role: "owner" });
      const membershipB = await ensureMembership(tenantB, { userId: userB.id, role: "owner" });

      await expect(findMembership(tenantA, userB.id)).resolves.toBeNull();
      await expect(updateMembershipRole(tenantA, membershipB.id, "viewer")).resolves.toBe(0);
      await expect(deleteMembership(tenantA, membershipB.id)).resolves.toBe(0);

      const reloaded = await findMembership(tenantB, userB.id);

      expect(reloaded?.role).toBe("owner");
    } finally {
      await prisma.membership.deleteMany({
        where: { organizationId: { in: [organizationA.id, organizationB.id] } },
      });
      await prisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } });
      await prisma.organization.deleteMany({
        where: { id: { in: [organizationA.id, organizationB.id] } },
      });
      await prisma.$disconnect();
    }
  });
});
