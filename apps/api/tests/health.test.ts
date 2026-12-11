import { describe, expect, it } from "vitest";

import { getLiveness, getReadiness } from "../src/modules/health/health.service";

import type { ReadinessChecks } from "../src/modules/health/health.service";

function checks(overrides: Partial<ReadinessChecks> = {}): ReadinessChecks {
  return {
    database: () => Promise.resolve(),
    redis: () => Promise.resolve(),
    ...overrides,
  };
}

describe("health service", () => {
  it("reports liveness without touching dependencies", () => {
    const result = getLiveness();

    expect(result).toMatchObject({ status: "ok", service: "api" });
    expect(typeof result.timestamp).toBe("string");
  });

  it("is ready when every dependency is up", async () => {
    const result = await getReadiness(checks());

    expect(result).toEqual({
      status: "ok",
      dependencies: {
        database: { status: "up" },
        redis: { status: "up" },
      },
    });
  });

  it("is unavailable when the database is down and keeps Redis status", async () => {
    const result = await getReadiness(
      checks({ database: () => Promise.reject(new Error("connection refused")) }),
    );

    expect(result).toEqual({
      status: "unavailable",
      dependencies: {
        database: { status: "down" },
        redis: { status: "up" },
      },
    });
  });

  it("is unavailable when both dependencies are down", async () => {
    const result = await getReadiness(
      checks({
        database: () => Promise.reject(new Error("no database")),
        redis: () => Promise.reject(new Error("no redis")),
      }),
    );

    expect(result.status).toBe("unavailable");
    expect(result.dependencies).toEqual({
      database: { status: "down" },
      redis: { status: "down" },
    });
  });

  it("does not leak dependency error details", async () => {
    const result = await getReadiness(
      checks({
        database: () =>
          Promise.reject(new Error("postgresql://kerjain:secret@localhost:5432/kerjain")),
      }),
    );
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain("postgresql://");
    expect(serialized).not.toContain("secret");
  });
});
