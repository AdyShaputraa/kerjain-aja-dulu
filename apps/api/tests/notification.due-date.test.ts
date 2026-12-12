import { describe, expect, it, vi } from "vitest";

import {
  dueSoonWindowEnd,
  localDateParts,
  runDueSoonNotifications,
  startNotificationScheduler,
} from "../src/modules/notifications/notification.due-date";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { NotificationDueSoonCard } from "../src/modules/notifications/notification.repository";

const now = new Date("2026-12-13T10:00:00.000Z");
const organizationId = "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const projectId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function dueSoonCard(overrides: Partial<NotificationDueSoonCard> = {}): NotificationDueSoonCard {
  return {
    cardId,
    title: "Fix login",
    dueDate: new Date("2026-12-14T12:00:00.000Z"),
    boardId,
    boardName: "Roadmap",
    projectId,
    organizationId,
    organizationTimezone: "Asia/Jakarta",
    assignees: [
      {
        id: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        email: "a@example.com",
        name: "A",
        locale: "id",
      },
      {
        id: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        email: "b@example.com",
        name: "B",
        locale: "en",
      },
    ],
    ...overrides,
  };
}

function events(): DomainEventPublisher {
  return { publish: vi.fn() };
}

describe("due soon time zone windows", () => {
  it("ends at midnight after tomorrow in Jakarta", () => {
    expect(localDateParts(now, "Asia/Jakarta")).toEqual({ year: 2026, month: 12, day: 13 });
    expect(dueSoonWindowEnd(now, "Asia/Jakarta").toISOString()).toBe("2026-12-14T17:00:00.000Z");
  });

  it("ends at midnight after tomorrow in New York", () => {
    expect(dueSoonWindowEnd(now, "America/New_York").toISOString()).toBe(
      "2026-12-15T05:00:00.000Z",
    );
  });

  it("falls back to UTC for an invalid time zone", () => {
    expect(dueSoonWindowEnd(now, "Not/AZone").toISOString()).toBe("2026-12-15T00:00:00.000Z");
  });
});

describe("runDueSoonNotifications", () => {
  it("publishes one event per assignee only for cards inside the window", async () => {
    const publisher = events();
    const repository = {
      listDueSoonCandidates: vi.fn(async () => [
        dueSoonCard(),
        dueSoonCard({
          cardId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
          dueDate: new Date("2026-12-15T12:00:00.000Z"),
        }),
      ]),
    };

    const published = await runDueSoonNotifications({
      repository,
      events: publisher,
      now: () => now,
    });

    expect(published).toBe(2);
    expect(publisher.publish).toHaveBeenCalledTimes(2);
    expect(publisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.due_soon",
        organizationId,
        occurredAt: now,
        payload: expect.objectContaining({
          cardId,
          boardId,
          projectId,
          dueDate: "2026-12-14T12:00:00.000Z",
          cardTitle: "Fix login",
        }),
        dedupeKey: `card.due_soon:${cardId}:af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e:2026-12-14T12:00:00.000Z`,
      }),
    );
  });

  it("publishes nothing when every candidate is outside the window", async () => {
    const publisher = events();
    const repository = {
      listDueSoonCandidates: vi.fn(async () => [
        dueSoonCard({ dueDate: new Date("2026-12-20T12:00:00.000Z") }),
      ]),
    };

    await expect(
      runDueSoonNotifications({ repository, events: publisher, now: () => now }),
    ).resolves.toBe(0);
    expect(publisher.publish).not.toHaveBeenCalled();
  });
});

describe("notification scheduler", () => {
  it("runs immediately and stops cleanly", async () => {
    vi.useFakeTimers();

    try {
      const repository = { listDueSoonCandidates: vi.fn(async () => []) };
      const logger = { info: vi.fn(), warn: vi.fn() };
      const stop = startNotificationScheduler({
        repository,
        events: events(),
        now: () => now,
        logger,
      });

      await vi.advanceTimersByTimeAsync(0);
      expect(repository.listDueSoonCandidates).toHaveBeenCalledTimes(1);

      stop();
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
      expect(repository.listDueSoonCandidates).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("logs a failed run without throwing", async () => {
    vi.useFakeTimers();

    try {
      const logger = { info: vi.fn(), warn: vi.fn() };
      const repository = {
        listDueSoonCandidates: vi.fn(async () => {
          throw new Error("database down");
        }),
      };
      const stop = startNotificationScheduler({
        repository,
        events: events(),
        now: () => now,
        logger,
      });

      await vi.advanceTimersByTimeAsync(0);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({ event: "notifications.due_soon_failed" }),
        expect.any(String),
      );
      stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
