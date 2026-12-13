import "dotenv/config";

import { prisma } from "../src/lib/prisma.js";

import { resetDemoOrganization, seedBaseOrganization, seedDemoOrganization } from "./seed-lib.js";

function env(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

function boolEnv(name: string, fallback: boolean): boolean {
  const value = process.env[name];

  if (value === undefined || value === "") {
    return fallback;
  }

  return !["0", "false", "no", "off"].includes(value.toLowerCase());
}

function seedInput() {
  return {
    organizationName: env("SEED_ORGANIZATION_NAME", "Kerjain Aja Dulu"),
    organizationSlug: env("SEED_ORGANIZATION_SLUG", "kerjain-aja-dulu"),
    allowedEmailDomains: env("SEED_ALLOWED_EMAIL_DOMAINS", "")
      .split(",")
      .map((domain) => domain.trim())
      .filter(Boolean),
    ownerEmail: env("SEED_OWNER_EMAIL", "owner@kerjain-aja-dulu.local"),
    ownerName: env("SEED_OWNER_NAME", "Owner"),
    ownerPassword: env("SEED_OWNER_PASSWORD", "correct horse battery staple"),
    demoEmailDomain: env("SEED_DEMO_EMAIL_DOMAIN", "kerjain-aja-dulu.local"),
    demoPassword: env(
      "SEED_DEMO_PASSWORD",
      env("SEED_OWNER_PASSWORD", "correct horse battery staple"),
    ),
    includePerformanceBoard: boolEnv("SEED_DEMO_PERFORMANCE_BOARD", true),
  };
}

async function main(): Promise<void> {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("Seed scripts cannot run in production.");
  }

  const input = seedInput();

  if (process.argv.includes("--reset")) {
    const result = await resetDemoOrganization(input);

    console.log(
      result.organizationDeleted
        ? `Deleted seeded organization "${result.organizationSlug}" and ${result.usersDeleted} demo account(s).`
        : `No seeded organization "${result.organizationSlug}" found; removed ${result.usersDeleted} demo account(s).`,
    );
    return;
  }

  if (process.argv.includes("--base")) {
    const result = await seedBaseOrganization(input);

    console.log(
      `Seeded organization "${result.organizationSlug}" and owner "${result.ownerEmail}"${
        result.ownerCreated ? " (created)" : " (existing)"
      }.`,
    );
    return;
  }

  const result = await seedDemoOrganization(input);

  console.log(`Seeded demo organization "${result.organizationSlug}".`);
  console.log(
    `Demo accounts: ${result.demoAccounts.map((account) => `${account.email} (${account.role})`).join(", ")}.`,
  );
  console.log("Passwords come from SEED_OWNER_PASSWORD and SEED_DEMO_PASSWORD.");
  console.log(
    `Rows: ${result.counts.projects} projects, ${result.counts.boards} boards, ${result.counts.lists} lists, ${result.counts.cards} cards (including subtasks and the performance board), ${result.counts.comments} comments, ${result.counts.notifications} notifications.`,
  );
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
