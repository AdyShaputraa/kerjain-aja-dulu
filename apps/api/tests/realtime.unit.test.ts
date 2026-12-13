import { describe, expect, it, vi } from "vitest";

import { createDomainEventBus, type DomainEvent } from "../src/lib/domain-events";
import {
  isBroadcastableEvent,
  mapDomainEventToProjectRealtimeEvent,
  mapDomainEventToRealtimeEvent,
} from "../src/modules/realtime/realtime.broadcast";
import { boardRoom, projectRoom, userRoom } from "../src/modules/realtime/realtime.gateway";
import {
  createMemoryPresenceStore,
  createResilientPresenceStore,
} from "../src/modules/realtime/realtime.presence";

import type { PresenceMember } from "../src/lib/contracts/realtime";
import type { PresenceStore } from "../src/modules/realtime/realtime.presence";

const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const entityId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const userId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function event(overrides: Partial<DomainEvent> = {}): DomainEvent {
  return {
    id: "event-1",
    name: "card.moved",
    occurredAt: "2026-01-01T00:00:00.000Z",
    organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    actorId: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    payload: {
      entityId,
      version: "2026-01-01T00:00:00.000Z",
      boardId,
      listId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    },
    ...overrides,
  };
}

function member(overrides: Partial<PresenceMember> = {}): PresenceMember {
  return {
    userId,
    name: "Andi",
    email: "andi@example.com",
    joinedAt: "2026-01-01T00:00:00.000Z",
    lastSeenAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("realtime broadcast mapping", () => {
  it("recognises list and card events only", () => {
    expect(isBroadcastableEvent("card.moved")).toBe(true);
    expect(isBroadcastableEvent("card.sprint_changed")).toBe(true);
    expect(isBroadcastableEvent("list.archived")).toBe(true);
    expect(isBroadcastableEvent("comment.created")).toBe(false);
    expect(isBroadcastableEvent("notification.created")).toBe(false);
  });

  it("maps a domain event into the envelope", () => {
    expect(mapDomainEventToRealtimeEvent(event())).toEqual({
      id: "event-1",
      type: "card.moved",
      boardId,
      entityId,
      version: "2026-01-01T00:00:00.000Z",
      payload: event().payload,
    });
  });

  it("drops events without the required identifiers", () => {
    expect(
      mapDomainEventToRealtimeEvent(event({ payload: { entityId, version: "v1" } })),
    ).toBeNull();
    expect(mapDomainEventToRealtimeEvent(event({ name: "comment.created" }))).toBeNull();
  });

  it("maps sprint events into the project envelope", () => {
    const projectId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

    expect(
      mapDomainEventToProjectRealtimeEvent(
        event({
          name: "sprint.started",
          payload: {
            entityId,
            projectId,
            sprintId: entityId,
            version: "2026-01-01T00:00:00.000Z",
          },
        }),
      ),
    ).toEqual({
      id: "event-1",
      type: "sprint.started",
      projectId,
      entityId,
      version: "2026-01-01T00:00:00.000Z",
      payload: {
        entityId,
        projectId,
        sprintId: entityId,
        version: "2026-01-01T00:00:00.000Z",
      },
    });
  });

  it("builds deterministic room names", () => {
    expect(boardRoom(boardId)).toBe(`board:${boardId}`);
    expect(projectRoom(boardId)).toBe(`project:${boardId}`);
    expect(userRoom(userId)).toBe(`user:${userId}`);
  });
});

describe("domain event bus dedupe", () => {
  it("delivers one handler call for a duplicate event key", async () => {
    const bus = createDomainEventBus();
    const handler = vi.fn();
    const unsubscribe = bus.subscribe("card.moved", handler);

    bus.publish({
      name: "card.moved",
      organizationId: "org",
      actorId: "actor",
      payload: { entityId, boardId },
      dedupeKey: "same-key",
    });
    bus.publish({
      name: "card.moved",
      organizationId: "org",
      actorId: "actor",
      payload: { entityId, boardId },
      dedupeKey: "same-key",
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(handler).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});

describe("presence stores", () => {
  it("keeps join order and prunes stale members", async () => {
    let now = new Date("2026-01-01T00:00:00.000Z");
    const store = createMemoryPresenceStore({ now: () => now, staleMs: 30_000 });

    await store.add(boardId, member({ lastSeenAt: "2026-01-01T00:00:00.000Z" }));
    await store.add(
      boardId,
      member({
        userId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        email: "b@example.com",
        joinedAt: "2026-01-01T00:00:01.000Z",
        lastSeenAt: "2026-01-01T00:00:01.000Z",
      }),
    );

    expect((await store.list(boardId)).map((entry) => entry.email)).toEqual([
      "andi@example.com",
      "b@example.com",
    ]);

    now = new Date("2026-01-01T00:01:00.000Z");

    expect(await store.list(boardId)).toEqual([]);
  });

  it("updates last seen on heartbeat and ignores unknown members", async () => {
    let now = new Date("2026-01-01T00:00:00.000Z");
    const store = createMemoryPresenceStore({ now: () => now });

    await store.add(boardId, member());
    now = new Date("2026-01-01T00:00:20.000Z");
    await store.heartbeat(boardId, userId);
    await store.heartbeat(boardId, "missing");

    expect((await store.list(boardId))[0]?.lastSeenAt).toBe("2026-01-01T00:00:20.000Z");
  });

  it("removes a member without touching the rest", async () => {
    const store = createMemoryPresenceStore({
      now: () => new Date("2026-01-01T00:00:05.000Z"),
    });

    await store.add(boardId, member());
    await store.add(boardId, member({ userId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" }));

    const remaining = await store.remove(boardId, userId);

    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.userId).toBe("cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e");
  });

  it("falls back to memory when Redis is unavailable and recovers", async () => {
    const fallback = createMemoryPresenceStore({
      now: () => new Date("2026-01-01T00:00:05.000Z"),
    });
    let unavailable = true;
    const primary: PresenceStore = {
      list: vi.fn(async () => {
        if (unavailable) {
          throw new Error("redis down");
        }

        return [];
      }),
      add: vi.fn(async (_boardId, entry) => {
        if (unavailable) {
          throw new Error("redis down");
        }

        return [entry];
      }),
      remove: vi.fn(async () => []),
      heartbeat: vi.fn(async () => undefined),
    };
    const logger = { warn: vi.fn() };
    const store = createResilientPresenceStore(primary, fallback, logger);

    await expect(store.add(boardId, member())).resolves.toHaveLength(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(await store.list(boardId)).toHaveLength(1);

    unavailable = false;

    await expect(store.list(boardId)).resolves.toEqual([]);
    expect(logger.warn).toHaveBeenCalledTimes(2);
  });
});
