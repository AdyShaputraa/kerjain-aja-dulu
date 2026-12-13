import { afterAll, describe, expect, it, vi } from "vitest";

import type { SeedDemoOrganizationInput } from "../scripts/seed-lib";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("demo seed integration", () => {
  const domains: string[] = [];
  let counter = 0;

  function fixture(includePerformanceBoard = false): SeedDemoOrganizationInput {
    counter += 1;

    const suffix = `${Date.now()}-${counter}`;
    const domain = `seed-demo-${suffix}.test`;
    const slug = `seed-demo-${suffix}`;

    domains.push(domain);

    return {
      organizationName: `Seed Demo ${suffix}`,
      organizationSlug: slug,
      ownerEmail: `owner@${domain}`,
      ownerName: "Seed Owner",
      ownerPassword: "correct horse battery staple",
      demoEmailDomain: domain,
      demoPassword: "correct horse battery staple",
      includePerformanceBoard,
    };
  }

  afterAll(async () => {
    if (!hasDatabase) {
      return;
    }

    const [{ prisma }, { resetDemoOrganization }] = await Promise.all([
      import("../src/lib/prisma"),
      import("../scripts/seed-lib"),
    ]);

    for (const domain of domains) {
      const organization = await prisma.organization.findFirst({
        where: { allowedEmailDomains: { has: domain } },
        select: { slug: true },
      });

      if (organization) {
        await resetDemoOrganization({
          organizationSlug: organization.slug,
          ownerEmail: `owner@${domain}`,
          demoEmailDomain: domain,
        });
      }

      await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    }

    await prisma.$disconnect();
  });

  it("seeds the same demo dataset twice without duplicates", async () => {
    const [{ prisma }, { seedDemoOrganization }] = await Promise.all([
      import("../src/lib/prisma"),
      import("../scripts/seed-lib"),
    ]);
    const input = fixture();
    const first = await seedDemoOrganization(input);
    const second = await seedDemoOrganization(input);

    expect(second.organizationId).toBe(first.organizationId);
    expect(second.counts).toMatchObject({
      users: 4,
      projects: 4,
      boards: 4,
      cards: 19,
      comments: 4,
      notifications: 2,
    });

    const [projects, boards, cards, comments, users] = await Promise.all([
      prisma.project.count({ where: { organizationId: first.organizationId } }),
      prisma.board.count({ where: { organizationId: first.organizationId } }),
      prisma.card.count({ where: { organizationId: first.organizationId } }),
      prisma.comment.count({ where: { organizationId: first.organizationId } }),
      prisma.user.count({ where: { email: { endsWith: `@${input.demoEmailDomain}` } } }),
    ]);

    expect({ projects, boards, cards, comments, users }).toEqual({
      projects: 4,
      boards: 4,
      cards: 19,
      comments: 4,
      users: 4,
    });

    const member = await prisma.user.findUniqueOrThrow({
      where: { email: `member@${input.demoEmailDomain}` },
      select: { emailVerifiedAt: true, passwordHash: true },
    });

    expect(member.emailVerifiedAt).toBeInstanceOf(Date);

    const { verifyPassword } = await import("../src/modules/auth/password.service");

    await expect(verifyPassword(member.passwordHash ?? "", input.demoPassword ?? "")).resolves.toBe(
      true,
    );
  });

  it("creates the 500-card performance board", async () => {
    const [{ prisma }, { seedDemoOrganization }] = await Promise.all([
      import("../src/lib/prisma"),
      import("../scripts/seed-lib"),
    ]);
    const input = fixture(true);

    await seedDemoOrganization(input);

    const organization = await prisma.organization.findUniqueOrThrow({
      where: { slug: input.organizationSlug },
      select: { id: true },
    });
    const board = await prisma.board.findFirstOrThrow({
      where: { organizationId: organization.id, name: "500 Card Stress Test" },
      select: { id: true },
    });

    await expect(prisma.card.count({ where: { boardId: board.id } })).resolves.toBe(500);
    await expect(prisma.list.count({ where: { boardId: board.id } })).resolves.toBe(5);
  });

  it("resets the demo organization and its accounts", async () => {
    const [{ prisma }, { resetDemoOrganization, seedDemoOrganization }] = await Promise.all([
      import("../src/lib/prisma"),
      import("../scripts/seed-lib"),
    ]);
    const input = fixture();

    const seeded = await seedDemoOrganization(input);
    const result = await resetDemoOrganization(input);

    expect(result).toMatchObject({ organizationDeleted: true, usersDeleted: 4 });
    await expect(
      prisma.organization.findUnique({ where: { id: seeded.organizationId } }),
    ).resolves.toBeNull();
    await expect(
      prisma.user.count({ where: { email: { endsWith: `@${input.demoEmailDomain}` } } }),
    ).resolves.toBe(0);
  });

  it("refuses to seed or reset in production", async () => {
    const { resetDemoOrganization, seedDemoOrganization } = await import("../scripts/seed-lib");
    const input = fixture();

    vi.stubEnv("NODE_ENV", "production");

    try {
      await expect(seedDemoOrganization(input)).rejects.toThrow(/cannot run in production/);
      await expect(resetDemoOrganization(input)).rejects.toThrow(/cannot run in production/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
