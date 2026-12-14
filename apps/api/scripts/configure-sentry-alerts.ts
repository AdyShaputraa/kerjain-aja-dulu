import "dotenv/config";

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import {
  applySentryAlertPlan,
  createSentryHttpClient,
  type SentryAlertPlan,
} from "../src/modules/observability/sentry-alerts.js";

function required(name: string): string {
  const value = process.env[name]?.trim() ?? "";

  if (value.length === 0) {
    throw new Error(`${name} is required to configure Sentry alerts.`);
  }

  return value;
}

async function loadPlan(): Promise<SentryAlertPlan> {
  const path =
    process.env["SENTRY_ALERT_PLAN"] ??
    fileURLToPath(new URL("../../../docs/observability/sentry-alerts.json", import.meta.url));
  const plan = JSON.parse(await readFile(path, "utf8")) as Partial<SentryAlertPlan>;

  if (!Array.isArray(plan.issueAlerts) || !Array.isArray(plan.metricAlerts)) {
    throw new Error(`The Sentry alert plan at ${path} must contain issueAlerts and metricAlerts.`);
  }

  return { issueAlerts: plan.issueAlerts, metricAlerts: plan.metricAlerts };
}

async function main(): Promise<void> {
  const plan = await loadPlan();

  if (process.env["DRY_RUN"] === "1") {
    console.log(JSON.stringify(plan, null, 2));

    return;
  }

  const organization = required("SENTRY_ORG");
  const project = required("SENTRY_PROJECT");
  const team = process.env["SENTRY_TEAM"]?.trim();
  const serialized = JSON.stringify(plan);

  if (serialized.includes("__TEAM_SLUG__") && !team) {
    throw new Error("SENTRY_TEAM is required because the alert plan targets a team.");
  }

  const withTeam = team
    ? (JSON.parse(serialized.replaceAll("__TEAM_SLUG__", team)) as SentryAlertPlan)
    : plan;
  const hydrated: SentryAlertPlan = {
    issueAlerts: withTeam.issueAlerts,
    metricAlerts: withTeam.metricAlerts.map((definition) => ({
      ...definition,
      projects: definition["projects"] ?? [project],
      ...(definition["owner"] === "__TEAM__" ? (team ? { owner: `team:${team}` } : {}) : {}),
    })),
  };

  const client = createSentryHttpClient({
    token: required("SENTRY_AUTH_TOKEN"),
    organization,
    project,
    baseUrl: process.env["SENTRY_BASE_URL"],
  });
  const summary = await applySentryAlertPlan(hydrated, client);

  console.log(`Sentry alerts created: ${summary.created.length}`);
  console.log(`Sentry alerts updated: ${summary.updated.length}`);

  for (const name of summary.created) {
    console.log(`  created: ${name}`);
  }

  for (const name of summary.updated) {
    console.log(`  updated: ${name}`);
  }
}

main().catch((error: unknown) => {
  console.error(
    `Sentry alert configuration failed: ${error instanceof Error ? error.message : "Unknown error"}`,
  );
  process.exitCode = 1;
});
