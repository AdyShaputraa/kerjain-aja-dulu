import type { BoardSnapshot } from "@/lib/api/workspace";

import { applyCardMove, applyListMove } from "@/lib/board/board-state";

export const REAL_TIME_EVENT_TYPES = [
  "list.created",
  "list.updated",
  "list.moved",
  "list.archived",
  "card.created",
  "card.updated",
  "card.moved",
  "card.deleted",
  "card.sprint_changed",
  "card.backlog_reordered",
  "card.custom_field_changed",
] as const;

export const PROJECT_REAL_TIME_EVENT_TYPES = [
  "sprint.created",
  "sprint.updated",
  "sprint.deleted",
  "sprint.started",
  "sprint.completed",
  "card.sprint_changed",
  "card.backlog_reordered",
] as const;

export type RealTimeEventType = (typeof REAL_TIME_EVENT_TYPES)[number];
export type ProjectRealTimeEventType = (typeof PROJECT_REAL_TIME_EVENT_TYPES)[number];

export interface RealtimeEnvelope {
  id: string;
  type: RealTimeEventType;
  boardId: string;
  entityId: string;
  version: string;
  payload: Record<string, unknown>;
}

export interface ProjectRealtimeEnvelope {
  id: string;
  type: ProjectRealTimeEventType;
  projectId: string;
  entityId: string;
  version: string;
  payload: Record<string, unknown>;
}

export interface PresenceUser {
  userId: string;
  name: string | null;
  email: string;
  joinedAt: string;
  lastSeenAt: string;
}

export type RealtimeConnectionState = "connecting" | "connected" | "reconnecting" | "polling";

export const POLLING_INTERVAL_MS = 12_000;
export const PRESENCE_HEARTBEAT_MS = 20_000;
export const RECONNECT_FALLBACK_MS = 10_000;

function stringValue(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

export function applyRealtimeEvent(
  snapshot: BoardSnapshot,
  envelope: RealtimeEnvelope,
): BoardSnapshot {
  switch (envelope.type) {
    case "card.moved": {
      const listId = stringValue(envelope.payload, "listId");

      if (listId === null) {
        return snapshot;
      }

      return applyCardMove(snapshot, {
        cardId: envelope.entityId,
        listId,
        beforeId: stringValue(envelope.payload, "beforeId"),
        afterId: stringValue(envelope.payload, "afterId"),
      });
    }

    case "card.deleted":
      return {
        ...snapshot,
        cards: snapshot.cards.filter((card) => card.id !== envelope.entityId),
      };

    case "list.moved":
      return applyListMove(snapshot, {
        listId: envelope.entityId,
        beforeId: stringValue(envelope.payload, "beforeId"),
        afterId: stringValue(envelope.payload, "afterId"),
      });

    case "list.archived":
      return {
        ...snapshot,
        lists: snapshot.lists.filter((list) => list.id !== envelope.entityId),
        cards: snapshot.cards.filter((card) => card.listId !== envelope.entityId),
      };

    default:
      return snapshot;
  }
}

export function isSnapshotEvent(type: RealTimeEventType): boolean {
  return (
    type === "list.created" ||
    type === "list.updated" ||
    type === "list.archived" ||
    type === "card.created" ||
    type === "card.updated" ||
    type === "card.sprint_changed" ||
    type === "card.backlog_reordered" ||
    type === "card.custom_field_changed"
  );
}

export interface RealtimeDedupe {
  accept(envelope: RealtimeEnvelope): boolean;
}

/**
 * Drops repeated event ids and stale versions per entity. The board room can
 * deliver the same event twice after a reconnect, and delivery order is not
 * guaranteed across adapter instances.
 */
export function createRealtimeDedupe(maxEntries = 500): RealtimeDedupe {
  const ids = new Set<string>();
  const order: string[] = [];
  const versions = new Map<string, string>();

  return {
    accept(envelope) {
      if (ids.has(envelope.id)) {
        return false;
      }

      const previous = versions.get(envelope.entityId);

      if (previous !== undefined && envelope.version <= previous) {
        return false;
      }

      ids.add(envelope.id);
      order.push(envelope.id);
      versions.set(envelope.entityId, envelope.version);

      while (order.length > maxEntries) {
        const removed = order.shift();

        if (removed !== undefined) {
          ids.delete(removed);
        }
      }

      return true;
    },
  };
}

export function presenceLabel(user: PresenceUser, currentUserId?: string): string {
  const name = user.name ?? user.email;

  return currentUserId === user.userId ? `${name} (you)` : name;
}
