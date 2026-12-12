import { logger as defaultLogger } from "../../lib/logger.js";

import type { DomainEventBus } from "../../lib/domain-events.js";
import type { NotificationServiceRepository } from "./notification.repository.js";
import type { Logger } from "pino";

const DUE_SOON_HORIZON_MS = 48 * 60 * 60 * 1000;
const SCHEDULER_INTERVAL_MS = 60 * 60 * 1000;

interface LocalDateParts {
  year: number;
  month: number;
  day: number;
}

function safeTimeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());

    return timeZone;
  } catch {
    return "UTC";
  }
}

export function localDateParts(date: Date, timeZone: string): LocalDateParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return { year: value("year"), month: value("month"), day: value("day") };
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const value = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  );

  return asUtc - date.getTime();
}

function zonedMidnight(parts: LocalDateParts, timeZone: string): Date {
  const guess = Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0);
  const first = new Date(guess - timeZoneOffsetMs(new Date(guess), timeZone));
  const second = new Date(guess - timeZoneOffsetMs(first, timeZone));

  return Math.abs(second.getTime() - first.getTime()) < 1_000 ? first : second;
}

export function startOfLocalDay(date: Date, timeZone: string): Date {
  return zonedMidnight(localDateParts(date, timeZone), timeZone);
}

/**
 * The end of tomorrow in the organization's time zone. A card due before this
 * instant is "due soon" for that organization, regardless of server time zone.
 */
export function dueSoonWindowEnd(now: Date, timeZone: string): Date {
  const today = localDateParts(now, timeZone);
  const tomorrow = new Date(Date.UTC(today.year, today.month - 1, today.day + 2));

  return zonedMidnight(
    {
      year: tomorrow.getUTCFullYear(),
      month: tomorrow.getUTCMonth() + 1,
      day: tomorrow.getUTCDate(),
    },
    timeZone,
  );
}

export interface DueSoonDeps {
  repository: Pick<NotificationServiceRepository, "listDueSoonCandidates">;
  events: Pick<DomainEventBus, "publish">;
  now?: () => Date;
}

export async function runDueSoonNotifications(deps: DueSoonDeps): Promise<number> {
  const now = deps.now?.() ?? new Date();
  const candidates = await deps.repository.listDueSoonCandidates(
    now,
    new Date(now.getTime() + DUE_SOON_HORIZON_MS),
  );
  let published = 0;

  for (const card of candidates) {
    if (card.dueDate > dueSoonWindowEnd(now, card.organizationTimezone)) {
      continue;
    }

    for (const assignee of card.assignees) {
      const dueDate = card.dueDate.toISOString();

      deps.events.publish({
        name: "card.due_soon",
        organizationId: card.organizationId,
        actorId: assignee.id,
        occurredAt: now,
        payload: {
          entityId: card.cardId,
          version: dueDate,
          boardId: card.boardId,
          projectId: card.projectId,
          cardId: card.cardId,
          userId: assignee.id,
          dueDate,
          cardTitle: card.title,
          boardName: card.boardName,
        },
        dedupeKey: `card.due_soon:${card.cardId}:${assignee.id}:${dueDate}`,
      });
      published += 1;
    }
  }

  return published;
}

export interface NotificationSchedulerDeps extends DueSoonDeps {
  logger?: Pick<Logger, "info" | "warn">;
}

export function startNotificationScheduler(deps: NotificationSchedulerDeps): () => void {
  const logger = deps.logger ?? defaultLogger;
  let running = false;

  async function tick(): Promise<void> {
    if (running) {
      return;
    }

    running = true;

    try {
      const published = await runDueSoonNotifications(deps);

      if (published > 0) {
        logger.info({ event: "notifications.due_soon", published }, "Published due soon events");
      }
    } catch (error) {
      logger.warn({ event: "notifications.due_soon_failed", err: error }, "Due soon job failed");
    } finally {
      running = false;
    }
  }

  void tick();

  const timer = setInterval(() => void tick(), SCHEDULER_INTERVAL_MS);

  timer.unref?.();

  return () => clearInterval(timer);
}
