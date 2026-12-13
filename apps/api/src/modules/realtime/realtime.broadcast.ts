import {
  PROJECT_REAL_TIME_EVENT_TYPES,
  REAL_TIME_EVENT_TYPES,
} from "../../lib/contracts/realtime.js";

import type {
  ProjectRealTimeEnvelope,
  ProjectRealTimeEventType,
  RealTimeEnvelope,
  RealTimeEventType,
} from "../../lib/contracts/realtime.js";
import type { DomainEvent } from "../../lib/domain-events.js";

const REAL_TIME_EVENT_SET: ReadonlySet<string> = new Set(REAL_TIME_EVENT_TYPES);
const PROJECT_REAL_TIME_EVENT_SET: ReadonlySet<string> = new Set(PROJECT_REAL_TIME_EVENT_TYPES);

export function isBroadcastableEvent(name: string): name is RealTimeEventType {
  return REAL_TIME_EVENT_SET.has(name);
}

export function isProjectBroadcastableEvent(name: string): name is ProjectRealTimeEventType {
  return PROJECT_REAL_TIME_EVENT_SET.has(name);
}

function payloadString(payload: DomainEvent["payload"], key: string): string | null {
  const value = payload[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Converts a domain event into the small, stable envelope the client consumes.
 * Only identifier and ordering metadata is forwarded, never full entities, so a
 * client cannot receive data for a board it did not join.
 */
export function mapDomainEventToRealtimeEvent(event: DomainEvent): RealTimeEnvelope | null {
  if (!isBroadcastableEvent(event.name)) {
    return null;
  }

  const boardId = payloadString(event.payload, "boardId");
  const entityId = payloadString(event.payload, "entityId");
  const version = payloadString(event.payload, "version");

  if (boardId === null || entityId === null || version === null) {
    return null;
  }

  return {
    id: event.id,
    type: event.name,
    boardId,
    entityId,
    version,
    payload: event.payload,
  };
}

/**
 * Sprint and backlog events are project-scoped, so they are delivered to a
 * project room instead of a board room. Clients still receive only identifiers
 * and ordering metadata.
 */
export function mapDomainEventToProjectRealtimeEvent(
  event: DomainEvent,
): ProjectRealTimeEnvelope | null {
  if (!isProjectBroadcastableEvent(event.name)) {
    return null;
  }

  const projectId = payloadString(event.payload, "projectId");
  const entityId = payloadString(event.payload, "entityId");
  const version = payloadString(event.payload, "version");

  if (projectId === null || entityId === null || version === null) {
    return null;
  }

  return {
    id: event.id,
    type: event.name,
    projectId,
    entityId,
    version,
    payload: event.payload,
  };
}
