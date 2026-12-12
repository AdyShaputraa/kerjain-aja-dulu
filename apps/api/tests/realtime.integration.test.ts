import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { createAccessTokenService } from "../src/lib/access-token.js";
import { domainEvents } from "../src/lib/domain-events.js";
import { prisma } from "../src/lib/prisma.js";

import {
  cleanupRealtimeTenant,
  connectClient,
  createRealtimeTenant,
  createTestAccessTokens,
  joinBoard,
  startRealtimeTestServer,
  waitForEvent,
} from "./realtime-test-server.js";

import type { RealTimeEnvelope } from "../src/lib/contracts/realtime.js";
import type { RealtimeTenantFixture, RealtimeTestServer } from "./realtime-test-server.js";
import type { Socket } from "socket.io-client";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("realtime gateway integration", () => {
  const accessTokens = createTestAccessTokens();
  const fixtures: RealtimeTenantFixture[] = [];
  const sockets: Socket[] = [];
  let server: RealtimeTestServer;
  let tenant: RealtimeTenantFixture;
  let otherTenant: RealtimeTenantFixture;

  async function client(role: "owner" | "member" | "viewer", boardId?: string): Promise<Socket> {
    const socket = await connectClient({
      url: server.url,
      token: tenant.actors[role].token,
      organizationId: tenant.organizationId,
      ...(boardId ? { boardId } : {}),
    });

    sockets.push(socket);

    return socket;
  }

  beforeAll(async () => {
    server = await startRealtimeTestServer();
    tenant = await createRealtimeTenant("primary", accessTokens);
    otherTenant = await createRealtimeTenant("secondary", accessTokens);
    fixtures.push(tenant, otherTenant);
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  afterAll(async () => {
    for (const socket of sockets) {
      socket.disconnect();
    }

    for (const fixture of fixtures) {
      await cleanupRealtimeTenant(fixture);
    }

    await server.close();
    await prisma.$disconnect();
  });

  it("rejects a connection without a valid access token", async () => {
    let code: string | undefined;

    try {
      await connectClient({
        url: server.url,
        token: "not-a-token",
        organizationId: tenant.organizationId,
      });
    } catch (error) {
      code = (error as Error & { data?: { code?: string } }).data?.code;
    }

    expect(code).toBe("UNAUTHENTICATED");
  });

  it("rejects an expired access token", async () => {
    const expiring = createAccessTokenService({
      secret: process.env["JWT_ACCESS_SECRET"] ?? "test-access-secret-at-least-32-characters",
      ttlSeconds: 1,
    });
    const token = await expiring.sign(tenant.actors.member.userId);

    await new Promise((resolve) => setTimeout(resolve, 1_100));

    let code: string | undefined;

    try {
      await connectClient({
        url: server.url,
        token,
        organizationId: tenant.organizationId,
      });
    } catch (error) {
      code = (error as Error & { data?: { code?: string } }).data?.code;
    }

    expect(code).toBe("UNAUTHENTICATED");
  });

  it("joins an authorized board room and rejects another tenant's board", async () => {
    const allowed = await client("member");
    const ack = await joinBoard(allowed, tenant.boardId);

    expect(ack.ok).toBe(true);
    expect(ack.users?.map((user) => user.userId)).toContain(tenant.actors.member.userId);

    const rejected = await joinBoard(allowed, otherTenant.boardId);

    expect(rejected).toMatchObject({ ok: false, status: 404 });
  });

  it("broadcasts a card move to every client in the board room", async () => {
    const first = await client("member");
    const second = await client("owner");
    const outsider = await client("viewer");
    const entityId = crypto.randomUUID();

    await joinBoard(first, tenant.boardId);
    await joinBoard(second, tenant.boardId);
    await connectClient({
      url: server.url,
      token: otherTenant.actors.member.token,
      organizationId: otherTenant.organizationId,
      boardId: otherTenant.boardId,
    }).then((socket) => {
      sockets.push(socket);
    });

    const received = waitForEvent<RealTimeEnvelope>(
      second,
      "board.event",
      (envelope) => envelope.entityId === entityId,
    );

    domainEvents.publish({
      name: "card.moved",
      organizationId: tenant.organizationId,
      actorId: tenant.actors.member.userId,
      payload: {
        entityId,
        boardId: tenant.boardId,
        version: new Date().toISOString(),
        listId: tenant.listId,
      },
      dedupeKey: `card.moved:${entityId}:integration`,
    });

    await expect(received).resolves.toMatchObject({
      type: "card.moved",
      boardId: tenant.boardId,
      entityId,
    });

    await expect(waitForEvent(outsider, "board.event", () => true, 250)).rejects.toThrow(
      "Timed out",
    );
  });

  it("tracks presence join and leave with coalesced snapshots", async () => {
    const first = await client("member");
    const second = await client("viewer");

    await joinBoard(first, tenant.boardId);

    const joined = waitForEvent<{ users: Array<{ userId: string }> }>(
      first,
      "presence.sync",
      (payload) => payload.users.some((user) => user.userId === tenant.actors.viewer.userId),
    );

    await joinBoard(second, tenant.boardId);

    const joinedSnapshot = await joined;

    expect(joinedSnapshot.users).toHaveLength(2);

    const left = waitForEvent<{ users: Array<{ userId: string }> }>(
      first,
      "presence.sync",
      (payload) => payload.users.length === 1,
    );

    second.disconnect();

    const leftSnapshot = await left;

    expect(leftSnapshot.users.map((user) => user.userId)).toEqual([tenant.actors.member.userId]);
  });

  it("delivers notification events only to the target user room", async () => {
    const target = await client("member");
    const other = await client("owner");
    const notificationId = crypto.randomUUID();
    const received = waitForEvent<{ userId: string; payload: Record<string, unknown> }>(
      target,
      "notification.created",
      (payload) => payload.userId === tenant.actors.member.userId,
    );

    domainEvents.publish({
      name: "notification.created",
      organizationId: tenant.organizationId,
      actorId: tenant.actors.owner.userId,
      payload: {
        entityId: notificationId,
        notificationId,
        userId: tenant.actors.member.userId,
        type: "mention",
      },
      dedupeKey: `notification.created:${notificationId}`,
    });

    await expect(received).resolves.toMatchObject({
      userId: tenant.actors.member.userId,
      payload: { type: "mention" },
    });

    await expect(waitForEvent(other, "notification.created", () => true, 250)).rejects.toThrow(
      "Timed out",
    );
  });
});
