import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "../src/lib/prisma.js";
import { runRealtimeSmoke } from "../src/modules/realtime/realtime.smoke.js";

import {
  cleanupRealtimeTenant,
  createRealtimeTenant,
  createTestAccessTokens,
  startRealtimeTestServer,
} from "./realtime-test-server.js";

import type { RealtimeTenantFixture, RealtimeTestServer } from "./realtime-test-server.js";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("realtime 100 connection smoke", () => {
  let server: RealtimeTestServer;
  let tenant: RealtimeTenantFixture;

  beforeAll(async () => {
    server = await startRealtimeTestServer();
    tenant = await createRealtimeTenant("smoke", createTestAccessTokens());
  });

  afterAll(async () => {
    await cleanupRealtimeTenant(tenant);
    await server.close();
    await prisma.$disconnect();
  });

  it("keeps 100 WebSocket clients connected and joined", { timeout: 60_000 }, async () => {
    const result = await runRealtimeSmoke({
      url: server.url,
      token: tenant.actors.member.token,
      organizationId: tenant.organizationId,
      boardId: tenant.boardId,
      connections: 100,
      timeoutMs: 30_000,
    });

    expect(result.failures).toEqual([]);
    expect(result.connected).toBe(100);
    expect(result.joined).toBe(100);
    expect(result.latencyMs?.p95).toBeLessThan(10_000);
    expect(result.heapUsedMb).toBeLessThan(512);
  });
});
