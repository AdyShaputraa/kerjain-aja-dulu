import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const backupScript = join(root, "scripts/backup/backup.sh");
const restoreScript = join(root, "scripts/backup/restore.sh");
const databaseUrl = process.env["DATABASE_URL"] ?? "";
const hasShellTools =
  process.platform !== "win32" &&
  spawnSync("sh", [
    "-c",
    "command -v pg_dump >/dev/null && command -v pg_restore >/dev/null && command -v psql >/dev/null && command -v openssl >/dev/null",
  ]).status === 0;
const canRun = Boolean(databaseUrl) && hasShellTools && process.env["RUN_BACKUP_TEST"] === "1";

function run(command: string, args: string[], env: Record<string, string> = {}): string {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed (${result.status}):\n${result.stdout}\n${result.stderr}`,
    );
  }

  return `${result.stdout}${result.stderr}`;
}

function scratchUrl(name: string): string {
  const url = new URL(databaseUrl);

  url.pathname = `/${name}`;

  return url.toString();
}

describe.skipIf(!canRun)("PostgreSQL backup and restore scripts", () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const databaseName = `kad_backup_${suffix.replace(/[^a-zA-Z0-9_]/g, "_")}`;
  const backupDir = mkdtempSync(join(tmpdir(), "kad-backup-"));

  afterAll(() => {
    rmSync(backupDir, { recursive: true, force: true });

    if (!databaseUrl) {
      return;
    }

    try {
      execFileSync(
        "psql",
        [
          databaseUrl,
          "--no-psqlrc",
          "-v",
          "ON_ERROR_STOP=1",
          "-c",
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${databaseName}' AND pid <> pg_backend_pid();`,
          "-c",
          `DROP DATABASE IF EXISTS "${databaseName}";`,
        ],
        { stdio: "ignore" },
      );
    } catch {
      // The database may not exist if the test failed before creation.
    }
  });

  it("backs up, encrypts, restores into a clean database, and verifies the manifest", () => {
    const env = {
      DATABASE_URL: databaseUrl,
      BACKUP_DIR: backupDir,
      BACKUP_RETENTION_DAYS: "0",
      BACKUP_ENCRYPTION_PASSPHRASE: "test-passphrase",
    };

    execFileSync("psql", [
      databaseUrl,
      "--no-psqlrc",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `CREATE DATABASE "${databaseName}";`,
    ]);

    const backupOutput = run("sh", [backupScript], env);
    const backupFile = /^backup_file=(.+)$/m.exec(backupOutput)?.[1]?.trim();

    expect(backupFile).toBeTruthy();
    expect(backupFile).toMatch(/\.dump\.enc$/);

    const restoreOutput = run("sh", [restoreScript, backupFile as string], {
      ...env,
      RESTORE_DATABASE_URL: scratchUrl(databaseName),
      RESTORE_FORCE: "1",
    });

    expect(restoreOutput).toContain("verify: ok (10 tables)");
    expect(restoreOutput).toContain("restore: ok");

    const counts = run("psql", [
      scratchUrl(databaseName),
      "--no-psqlrc",
      "-At",
      "-F",
      "|",
      "-c",
      "SELECT (SELECT count(*) FROM cards), (SELECT count(*) FROM organizations);",
    ]).trim();
    const sourceCounts = run("psql", [
      databaseUrl,
      "--no-psqlrc",
      "-At",
      "-F",
      "|",
      "-c",
      "SELECT (SELECT count(*) FROM cards), (SELECT count(*) FROM organizations);",
    ]).trim();

    expect(counts).toBe(sourceCounts);
  });

  it("refuses to overwrite a non-empty target without RESTORE_FORCE", () => {
    const backupFile = run("sh", ["-c", `ls -1t ${backupDir}/*.dump.enc | head -n 1`]).trim();

    const result = spawnSync("sh", [restoreScript, backupFile], {
      encoding: "utf8",
      env: {
        ...process.env,
        BACKUP_ENCRYPTION_PASSPHRASE: "test-passphrase",
        RESTORE_DATABASE_URL: scratchUrl(databaseName),
      },
    });

    expect(result.status).not.toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain("is not empty");
  });

  it("fails clearly with the wrong encryption passphrase", () => {
    const backupFile = run("sh", ["-c", `ls -1t ${backupDir}/*.dump.enc | head -n 1`]).trim();
    const result = spawnSync("sh", [restoreScript, backupFile], {
      encoding: "utf8",
      env: {
        ...process.env,
        BACKUP_ENCRYPTION_PASSPHRASE: "wrong-passphrase",
        RESTORE_DATABASE_URL: scratchUrl(databaseName),
        RESTORE_FORCE: "1",
      },
    });

    expect(result.status).not.toBe(0);
  });
});
