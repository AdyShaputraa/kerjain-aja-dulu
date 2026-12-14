import { createHash } from "node:crypto";

import { logger as defaultLogger } from "./logger.js";

import type { Logger } from "pino";

export const DOMAIN_EVENT_NAMES = [
  "project.created",
  "project.updated",
  "project.archived",
  "project.favorited",
  "project.deleted",
  "board.created",
  "board.updated",
  "board.archived",
  "board.favorited",
  "board.deleted",
  "list.created",
  "list.updated",
  "list.moved",
  "list.archived",
  "card.created",
  "card.updated",
  "card.moved",
  "card.deleted",
  "card.assignee_added",
  "card.assignee_removed",
  "card.label_added",
  "card.label_removed",
  "card.subtask_created",
  "card.subtask_updated",
  "card.subtask_completed",
  "card.subtask_deleted",
  "card.sprint_changed",
  "card.backlog_reordered",
  "card.custom_field_changed",
  "sprint.created",
  "sprint.updated",
  "sprint.deleted",
  "sprint.started",
  "sprint.completed",
  "label.created",
  "label.updated",
  "label.deleted",
  "comment.created",
  "comment.updated",
  "comment.deleted",
  "comment.mentioned",
  "attachment.uploaded",
  "attachment.deleted",
  "notification.created",
  "card.due_soon",
  "custom_field.created",
  "custom_field.updated",
  "custom_field.deleted",
  "automation_rule.created",
  "automation_rule.updated",
  "automation_rule.deleted",
  "automation.triggered",
  "automation.job_enqueued",
  "auth.2fa.enabled",
  "auth.2fa.disabled",
  "auth.2fa.challenge_failed",
  "auth.sso.config_updated",
  "auth.sso.config_tested",
  "auth.sso.login",
  "auth.sso.user_provisioned",
  "auth.sso.break_glass",
  "auth.sso.enforcement_enabled",
  "audit.recorded",
  "privacy.export_requested",
  "privacy.export_ready",
  "privacy.export_failed",
  "privacy.deletion_requested",
  "privacy.deletion_cancelled",
  "privacy.account_deleted",
  "privacy.retention_updated",
  "privacy.cleanup_completed",
] as const;

export type DomainEventName = (typeof DOMAIN_EVENT_NAMES)[number];

export type DomainEventPayload = Record<string, string | number | boolean | null | string[]>;

export interface DomainEvent {
  id: string;
  name: DomainEventName;
  occurredAt: string;
  organizationId: string;
  actorId: string;
  payload: DomainEventPayload;
}

export interface PublishDomainEventInput {
  name: DomainEventName;
  organizationId: string;
  actorId: string;
  payload: DomainEventPayload;
  occurredAt?: Date;
  dedupeKey?: string;
}

export type DomainEventHandler = (event: DomainEvent) => void | Promise<void>;

export interface DomainEventPublisher {
  publish(input: PublishDomainEventInput): void;
}

export interface DomainEventBus extends DomainEventPublisher {
  subscribe(name: DomainEventName, handler: DomainEventHandler): () => void;
}

export interface DomainEventBusOptions {
  logger?: Pick<Logger, "info" | "warn">;
  now?: () => Date;
  dedupeTtlMs?: number;
  maxDedupeEntries?: number;
}

const DEFAULT_DEDUPE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_DEDUPE_ENTRIES = 2000;

function eventId(key: string): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

/**
 * In-process publisher used until a durable broker is introduced. Handlers run
 * after the caller's database write and their failures are logged, never thrown,
 * so a failed notification cannot roll back the primary change.
 */
export function createDomainEventBus(options: DomainEventBusOptions = {}): DomainEventBus {
  const logger = options.logger;
  const now = options.now ?? (() => new Date());
  const dedupeTtlMs = options.dedupeTtlMs ?? DEFAULT_DEDUPE_TTL_MS;
  const maxDedupeEntries = options.maxDedupeEntries ?? DEFAULT_MAX_DEDUPE_ENTRIES;
  const subscribers = new Map<DomainEventName, Set<DomainEventHandler>>();
  const seen = new Map<string, number>();

  function prune(timestamp: number): void {
    for (const [key, seenAt] of seen) {
      if (timestamp - seenAt <= dedupeTtlMs) {
        continue;
      }

      seen.delete(key);
    }

    while (seen.size > maxDedupeEntries) {
      const oldest = seen.keys().next().value;

      if (oldest === undefined) {
        break;
      }

      seen.delete(oldest);
    }
  }

  return {
    subscribe(name, handler) {
      const handlers = subscribers.get(name) ?? new Set<DomainEventHandler>();

      handlers.add(handler);
      subscribers.set(name, handlers);

      return () => {
        handlers.delete(handler);
      };
    },

    publish(input) {
      const occurredAt = input.occurredAt ?? now();
      const dedupeKey =
        input.dedupeKey ??
        [
          input.name,
          input.organizationId,
          input.actorId,
          String(input.payload["entityId"] ?? ""),
          String(input.payload["version"] ?? ""),
        ].join(":");

      prune(occurredAt.getTime());

      if (seen.has(dedupeKey)) {
        logger?.info(
          {
            event: "domain.event.duplicate",
            name: input.name,
            organizationId: input.organizationId,
          },
          "Skipped a duplicate domain event",
        );

        return;
      }

      seen.set(dedupeKey, occurredAt.getTime());

      const event: DomainEvent = {
        id: eventId(dedupeKey),
        name: input.name,
        occurredAt: occurredAt.toISOString(),
        organizationId: input.organizationId,
        actorId: input.actorId,
        payload: input.payload,
      };

      logger?.info(
        {
          event: "domain.event",
          domainEventId: event.id,
          name: event.name,
          organizationId: event.organizationId,
          actorId: event.actorId,
          payload: event.payload,
        },
        "Domain event",
      );

      const handlers = [...(subscribers.get(event.name) ?? [])];

      if (handlers.length === 0) {
        return;
      }

      void Promise.resolve().then(async () => {
        for (const handler of handlers) {
          try {
            await handler(event);
          } catch (error) {
            logger?.warn(
              {
                event: "domain.event.handler_failed",
                domainEventId: event.id,
                name: event.name,
                err: error,
              },
              "Domain event handler failed",
            );
          }
        }
      });
    },
  };
}

export const domainEvents = createDomainEventBus({ logger: defaultLogger });
