import "dotenv/config";

import { prisma } from "../src/lib/prisma.js";

import { resetBaseOrganization, seedBaseOrganization } from "./seed-lib.js";

function env(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

async function main(): Promise<void> {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("Seed scripts cannot run in production.");
  }

  const slug = env("SEED_ORGANIZATION_SLUG", "kerjain-aja-dulu");

  if (process.argv.includes("--reset")) {
    const deleted = await resetBaseOrganization(slug);

    console.log(
      deleted
        ? `Deleted seeded organization "${slug}".`
        : `No seeded organization "${slug}" found.`,
    );
    return;
  }

  const result = await seedBaseOrganization({
    organizationName: env("SEED_ORGANIZATION_NAME", "Kerjain Aja Dulu"),
    organizationSlug: slug,
    allowedEmailDomains: env("SEED_ALLOWED_EMAIL_DOMAINS", "")
      .split(",")
      .map((domain) => domain.trim())
      .filter(Boolean),
    ownerEmail: env("SEED_OWNER_EMAIL", "owner@kerjain-aja-dulu.local"),
    ownerName: env("SEED_OWNER_NAME", "Owner"),
    ownerPassword: env("SEED_OWNER_PASSWORD", "correct horse battery staple"),
  });

  console.log(
    `Seeded organization "${result.organizationSlug}" and owner "${result.ownerEmail}"${
      result.ownerCreated ? " (created)" : " (existing)"
    }.`,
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
