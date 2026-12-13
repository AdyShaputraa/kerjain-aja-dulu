import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { E2E_ACCOUNT } from "./fixtures";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

const seedEnvironment = {
  ...process.env,
  SEED_ORGANIZATION_NAME: "Kerjain E2E",
  SEED_ORGANIZATION_SLUG: "kerjain-e2e",
  SEED_ALLOWED_EMAIL_DOMAINS: "kerjain-e2e.local",
  SEED_OWNER_EMAIL: E2E_ACCOUNT.email,
  SEED_OWNER_NAME: "E2E Owner",
  SEED_OWNER_PASSWORD: E2E_ACCOUNT.password,
  SEED_DEMO_EMAIL_DOMAIN: "kerjain-e2e.local",
  SEED_DEMO_PASSWORD: E2E_ACCOUNT.password,
  SEED_DEMO_PERFORMANCE_BOARD: "false",
  NEXT_TELEMETRY_DISABLED: "1",
};

function run(command: string, env: NodeJS.ProcessEnv = process.env): void {
  execSync(command, {
    cwd: repositoryRoot,
    env,
    stdio: "inherit",
  });
}

export default function globalSetup(): void {
  run("pnpm --filter @kad/shared build");
  run("pnpm --filter @kad/ui build");
  run("pnpm --filter @kad/api db:migrate:deploy");
  run("pnpm --filter @kad/api db:seed:reset", seedEnvironment);
  run("pnpm --filter @kad/api db:seed", seedEnvironment);
}
