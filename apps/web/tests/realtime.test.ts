import { describe, expect, it } from "vitest";

import type { BoardSnapshot, WorkspaceCard, WorkspaceList } from "@/lib/api/workspace";

import {
  applyRealtimeEvent,
  createRealtimeDedupe,
  isSnapshotEvent,
  presenceLabel,
  type PresenceUser,
  type RealtimeEnvelope,
} from "@/lib/realtime/realtime";
import { readSocketErrorCode } from "@/lib/realtime/socket";

const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listA = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listB = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function list(id: string, name: string, position: string): WorkspaceList {
  return {
    id,
    boardId,
    name,
    position,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function card(id: string, listId: string, position: string): WorkspaceCard {
  return {
    id,
    boardId,
    listId,
    title: id,
    description: null,
    position,
    dueDate: null,
    createdById: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function snapshot(): BoardSnapshot {
  const cardA = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
  const cardB = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
  const cardC = "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

  return {
    board: {
      id: boardId,
      projectId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
      name: "Board",
      description: null,
      backgroundPreset: "ocean",
      archivedAt: null,
      isFavorite: false,
      createdById: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    lists: [list(listA, "Todo", "i"), list(listB, "Doing", "j")],
    cards: [card(cardA, listA, "i"), card(cardB, listA, "j"), card(cardC, listB, "i")],
    version: "v1",
  };
}

function envelope(overrides: Partial<RealtimeEnvelope> = {}): RealtimeEnvelope {
  return {
    id: "event-1",
    type: "card.moved",
    boardId,
    entityId: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    version: "2026-01-01T00:00:00.000Z",
    payload: { listId: listB, beforeId: null, afterId: null },
    ...overrides,
  };
}

describe("applyRealtimeEvent", () => {
  it("moves a card into another list without a refetch", () => {
    const next = applyRealtimeEvent(snapshot(), envelope());
    const moved = next.cards.find((entry) => entry.id === envelope().entityId);

    expect(moved?.listId).toBe(listB);
    expect(next.cards.filter((entry) => entry.listId === listB)).toHaveLength(2);
  });

  it("removes a deleted card", () => {
    const next = applyRealtimeEvent(snapshot(), envelope({ type: "card.deleted", payload: {} }));

    expect(next.cards).toHaveLength(2);
  });

  it("removes an archived list with its cards", () => {
    const next = applyRealtimeEvent(
      snapshot(),
      envelope({ type: "list.archived", entityId: listA, payload: {} }),
    );

    expect(next.lists.map((entry) => entry.id)).toEqual([listB]);
    expect(next.cards.every((entry) => entry.listId === listB)).toBe(true);
  });

  it("reorders a list from before/after bounds", () => {
    const next = applyRealtimeEvent(
      snapshot(),
      envelope({
        type: "list.moved",
        entityId: listB,
        payload: { beforeId: null, afterId: listA },
      }),
    );

    expect(next.lists.map((entry) => entry.id)).toEqual([listB, listA]);
  });

  it("leaves snapshot events for the query cache to refetch", () => {
    const current = snapshot();

    expect(applyRealtimeEvent(current, envelope({ type: "card.updated" }))).toBe(current);
    expect(isSnapshotEvent("card.updated")).toBe(true);
    expect(isSnapshotEvent("card.moved")).toBe(false);
  });
});

describe("realtime dedupe", () => {
  it("drops duplicate ids and stale versions", () => {
    const dedupe = createRealtimeDedupe();

    expect(dedupe.accept(envelope())).toBe(true);
    expect(dedupe.accept(envelope())).toBe(false);
    expect(dedupe.accept(envelope({ id: "event-2", version: "2025-12-31T00:00:00.000Z" }))).toBe(
      false,
    );
    expect(dedupe.accept(envelope({ id: "event-3", version: "2026-01-02T00:00:00.000Z" }))).toBe(
      true,
    );
  });

  it("bounds the remembered event ids", () => {
    const dedupe = createRealtimeDedupe(2);

    expect(dedupe.accept(envelope({ id: "one" }))).toBe(true);
    expect(dedupe.accept(envelope({ id: "two", version: "2026-01-02T00:00:00.000Z" }))).toBe(true);
    expect(dedupe.accept(envelope({ id: "three", version: "2026-01-03T00:00:00.000Z" }))).toBe(
      true,
    );
    expect(dedupe.accept(envelope({ id: "one", version: "2026-01-04T00:00:00.000Z" }))).toBe(true);
  });
});

describe("socket helpers", () => {
  it("reads an error code from a connect_error payload", () => {
    const error = Object.assign(new Error("nope"), { data: { code: "UNAUTHENTICATED" } });

    expect(readSocketErrorCode(error)).toBe("UNAUTHENTICATED");
    expect(readSocketErrorCode(new Error("nope"))).toBeNull();
  });

  it("labels the current user in presence", () => {
    const user: PresenceUser = {
      userId: "user-1",
      name: "Andi",
      email: "andi@example.com",
      joinedAt: "2026-01-01T00:00:00.000Z",
      lastSeenAt: "2026-01-01T00:00:00.000Z",
    };

    expect(presenceLabel(user, "user-1")).toBe("Andi (you)");
    expect(presenceLabel(user, "user-2")).toBe("Andi");
  });
});
