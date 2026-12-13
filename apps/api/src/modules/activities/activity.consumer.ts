import { DOMAIN_EVENT_NAMES, domainEvents } from "../../lib/domain-events.js";

import { activityServiceRepository } from "./activity.repository.js";

import type { DomainEvent, DomainEventPayload } from "../../lib/domain-events.js";
import type { RecordActivityInput } from "./activity.repository.js";
import type { Prisma } from "@prisma/client";

const METADATA_KEYS = [
  "listId",
  "fromListId",
  "fields",
  "labelId",
  "userId",
  "mentions",
  "parentCardId",
  "fileName",
  "mimeType",
  "sizeBytes",
  "archived",
  "favorite",
  "backgroundPreset",
  "color",
  "sprintId",
  "fromSprintId",
  "sprintName",
  "carryOver",
  "carriedOver",
  "targetSprintId",
  "backlogRank",
  "startDate",
  "endDate",
  "status",
  "name",
  "fieldId",
  "fieldKey",
] as const;

const SKIPPED_EVENTS: ReadonlySet<string> = new Set([
  "board.favorited",
  "project.favorited",
  "card.due_soon",
  "automation.triggered",
  "automation.job_enqueued",
  "auth.2fa.enabled",
  "auth.2fa.disabled",
  "auth.2fa.challenge_failed",
  "audit.recorded",
  "privacy.export_requested",
  "privacy.export_ready",
  "privacy.export_failed",
  "privacy.deletion_requested",
  "privacy.deletion_cancelled",
  "privacy.account_deleted",
  "privacy.retention_updated",
  "privacy.cleanup_completed",
]);

function payloadString(payload: DomainEventPayload, key: string): string | null {
  const value = payload[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

function metadataFrom(payload: DomainEventPayload): Record<string, unknown> {
  const metadata: Record<string, unknown> = {};

  for (const key of METADATA_KEYS) {
    const value = payload[key];

    if (value !== undefined) {
      metadata[key] = value;
    }
  }

  return metadata;
}

/**
 * Maps a domain event onto an activity row. Only board-scoped events are
 * recorded, and only whitelisted metadata is stored so comment bodies, tokens,
 * and other sensitive values never leak into the activity log.
 */
export function mapDomainEventToActivity(event: DomainEvent): RecordActivityInput | null {
  if (event.name.startsWith("project.") || SKIPPED_EVENTS.has(event.name)) {
    return null;
  }

  const entityId = payloadString(event.payload, "entityId");

  if (entityId === null) {
    return null;
  }

  const metadata = metadataFrom(event.payload);

  if (event.name.startsWith("sprint.")) {
    return {
      eventId: event.id,
      organizationId: event.organizationId,
      boardId: null,
      sprintId: entityId,
      cardId: null,
      actorId: event.actorId,
      verb: event.name,
      entityType: "sprint",
      entityId,
      metadata: metadata as Prisma.InputJsonValue,
      createdAt: new Date(event.occurredAt),
    };
  }

  const boardId = payloadString(event.payload, "boardId");

  if (boardId === null) {
    return null;
  }

  const parentCardId = payloadString(event.payload, "parentCardId");
  const payloadCardId = payloadString(event.payload, "cardId");
  const cardId = parentCardId ?? payloadCardId;
  const sprintId = payloadString(event.payload, "sprintId");

  if (parentCardId !== null) {
    metadata["subtaskId"] = entityId;
  }

  return {
    eventId: event.id,
    organizationId: event.organizationId,
    boardId,
    sprintId,
    cardId: event.name.startsWith("card.") && parentCardId === null ? entityId : cardId,
    actorId: event.actorId,
    verb: event.name,
    entityType: event.name.split(".")[0] ?? "unknown",
    entityId,
    metadata: metadata as Prisma.InputJsonValue,
    createdAt: new Date(event.occurredAt),
  };
}

let started = false;

export function startActivityConsumer(): void {
  if (started) {
    return;
  }

  started = true;

  for (const name of DOMAIN_EVENT_NAMES) {
    domainEvents.subscribe(name, async (event) => {
      const input = mapDomainEventToActivity(event);

      if (input !== null) {
        await activityServiceRepository.record(input);
      }
    });
  }
}
