import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@prisma/client";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

interface Actor {
  userId: string;
  email: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<"owner" | "admin" | "member" | "viewer", Actor>;
}

describe.skipIf(!hasDatabase)("project role override integration", () => {
  let prisma: PrismaClient;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Project RBAC ${label} ${suffix}`,
        slug: `project-rbac-${label}-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });
    organizationIds.push(organization.id);

    const actors = {} as TenantFixture["actors"];

    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      const email = `${label}-${role}-${suffix}@${domain}`;
      const user = await prisma.user.create({
        data: {
          email,
          name: `${label} ${role}`,
          emailVerifiedAt: new Date(),
        },
      });

      await prisma.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role,
          status: "active",
        },
      });

      actors[role] = { userId: user.id, email };
    }

    return { organizationId: organization.id, actors };
  }

  beforeAll(async () => {
    const { prisma: client } = await import("../src/lib/prisma");

    prisma = client;
    suffix = `${Date.now()}`;
    domain = `project-rbac-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("resolves demoting overrides, admin bypass, and cross-tenant denial", async () => {
    const tenantA = await createTenant("a");
    const tenantB = await createTenant("b");
    const project = await prisma.project.create({
      data: { organizationId: tenantA.organizationId, name: "Project A", key: "PRJA" },
    });
    const { createRbacService } = await import("../src/modules/rbac/rbac.service");
    const { projectRbacRepository } = await import("../src/modules/rbac/rbac.repository");
    const service = createRbacService({ repository: projectRbacRepository });
    const actor = (tenant: TenantFixture, role: "owner" | "admin" | "member") => ({
      userId: tenant.actors[role].userId,
      role,
      tenant: { organizationId: tenant.organizationId },
    });

    await expect(
      service.setProjectRole(
        actor(tenantA, "owner"),
        project.id,
        tenantA.actors.member.userId,
        "viewer",
      ),
    ).resolves.toMatchObject({ role: "viewer", effectiveRole: "viewer" });

    await expect(
      service.getEffectiveRole(actor(tenantA, "admin"), project.id, tenantA.actors.member.userId),
    ).resolves.toEqual({ role: "viewer", source: "project_override" });

    await expect(
      service.getEffectiveRole(actor(tenantA, "owner"), project.id, tenantA.actors.admin.userId),
    ).resolves.toEqual({ role: "admin", source: "admin_bypass" });

    await expect(
      service.setProjectRole(
        actor(tenantA, "admin"),
        project.id,
        tenantA.actors.viewer.userId,
        "admin",
      ),
    ).rejects.toMatchObject({ code: "PROJECT_ROLE_ESCALATION" });

    await expect(
      service.setProjectRole(
        actor(tenantB, "owner"),
        project.id,
        tenantB.actors.member.userId,
        "viewer",
      ),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      service.getEffectiveRole(actor(tenantA, "owner"), project.id, tenantB.actors.member.userId),
    ).rejects.toMatchObject({ status: 404 });
  });
});
