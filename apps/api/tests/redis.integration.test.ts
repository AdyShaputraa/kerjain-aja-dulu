import { describe, expect, it } from "vitest";

const hasRedis = Boolean(process.env["REDIS_URL"]);

describe.skipIf(!hasRedis)("redis integration", () => {
  it("responds to ping", async () => {
    const { redis } = await import("../src/lib/redis");

    try {
      await expect(redis.ping()).resolves.toBe("PONG");
    } finally {
      redis.disconnect();
    }
  });
});
