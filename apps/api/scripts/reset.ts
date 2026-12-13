import "dotenv/config";

import { prisma } from "../src/lib/prisma.js";

import { resetDemoOrganization } from "./seed-lib.js";

function env(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

async function main(): Promise<void> {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("Demo reset cannot run in production.");
  }

  const result = await resetDemoOrganization({
    organizationSlug: env("SEED_ORGANIZATION_SLUG", "kerjain-aja-dulu"),
    ownerEmail: env("SEED_OWNER_EMAIL", "owner@kerjain-aja-dulu.local"),
    demoEmailDomain: env("SEED_DEMO_EMAIL_DOMAIN", "kerjain-aja-dulu.local"),
  });

  console.log(
    result.organizationDeleted
      ? `Deleted seeded organization "${result.organizationSlug}" and ${result.usersDeleted} demo account(s).`
      : `No seeded organization "${result.organizationSlug}" found; removed ${result.usersDeleted} demo account(s).`,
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
