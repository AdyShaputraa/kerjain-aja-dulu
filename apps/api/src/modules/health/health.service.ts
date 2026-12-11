export type DependencyStatus = "up" | "down";

export interface ReadinessChecks {
  database: () => Promise<unknown>;
  redis: () => Promise<unknown>;
}

export interface ReadinessResult {
  status: "ok" | "unavailable";
  dependencies: {
    database: { status: DependencyStatus };
    redis: { status: DependencyStatus };
  };
}

export interface LivenessResult {
  status: "ok";
  service: "api";
  timestamp: string;
}

export function getLiveness(): LivenessResult {
  return {
    status: "ok",
    service: "api",
    timestamp: new Date().toISOString(),
  };
}

async function runCheck(check: () => Promise<unknown>): Promise<DependencyStatus> {
  try {
    await check();

    return "up";
  } catch {
    return "down";
  }
}

export async function getReadiness(checks: ReadinessChecks): Promise<ReadinessResult> {
  const [database, redis] = await Promise.all([runCheck(checks.database), runCheck(checks.redis)]);

  return {
    status: database === "up" && redis === "up" ? "ok" : "unavailable",
    dependencies: {
      database: { status: database },
      redis: { status: redis },
    },
  };
}
