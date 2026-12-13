import { describe, expect, it, vi } from "vitest";

import {
  createNotificationService,
  decodeNotificationCursor,
  encodeNotificationCursor,
} from "../src/modules/notifications/notification.service";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  NotificationServiceRepository,
  NotificationRecord,
} from "../src/modules/notifications/notification.repository";
import type { NotificationEmailSender } from "../src/modules/notifications/notification.service";
import type { TenantContext } from "../src/modules/tenancy/tenant-context";

const tenant: TenantContext = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const userId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const notificationId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-12-13T08:00:00.000Z");

function notification(overrides: Partial<NotificationRecord> = {}): NotificationRecord {
  return {
    id: notificationId,
    type: "mention",
    title: "Anda disebut",
    body: "Andi menyebut Anda.",
    data: { boardId, cardId },
    readAt: null,
    createdAt: now,
    ...overrides,
  };
}

function preferences() {
  return [
    {
      type: "mention" as const,
      inApp: true,
      email: true,
      updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    },
    {
      type: "assignment" as const,
      inApp: true,
      email: true,
      updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    },
    {
      type: "comment" as const,
      inApp: true,
      email: true,
      updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    },
    {
      type: "due_date" as const,
      inApp: true,
      email: true,
      updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    },
  ];
}

function createRepository(
  overrides: Partial<NotificationServiceRepository> = {},
): NotificationServiceRepository {
  return {
    list: vi.fn(async () => []),
    unreadCount: vi.fn(async () => 0),
    markRead: vi.fn(async () => null),
    markAllRead: vi.fn(async () => 0),
    create: vi.fn(async () => notification()),
    findTargetAvailability: vi.fn(async () => ({ boardIds: [], cardIds: [] })),
    ensurePreferences: vi.fn(async () => preferences()),
    updatePreferences: vi.fn(async () => preferences()),
    findPreference: vi.fn(async () => null),
    findUserContact: vi.fn(async () => ({
      id: userId,
      email: "andi@example.com",
      name: "Andi",
      locale: "id",
    })),
    findCardContext: vi.fn(async () => null),
    findSprintContext: vi.fn(async () => null),
    findMembershipRole: vi.fn(async () => "member"),
    listDueSoonCandidates: vi.fn(async () => []),
    ...overrides,
  };
}

function createEvents(): DomainEventPublisher {
  return { publish: vi.fn() };
}

function createEmail(): NotificationEmailSender {
  return { enqueue: vi.fn(async () => true) };
}

function createService(
  repository: NotificationServiceRepository = createRepository(),
  events: DomainEventPublisher = createEvents(),
  email: NotificationEmailSender = createEmail(),
) {
  return {
    service: createNotificationService({ repository, events, email, now: () => now }),
    repository,
    events,
    email,
  };
}

describe("notification service listing", () => {
  it("paginates and annotates target availability", async () => {
    const repository = createRepository({
      list: vi.fn(async () => [
        notification({ id: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" }),
        notification({ id: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" }),
        notification({ id: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" }),
      ]),
      unreadCount: vi.fn(async () => 3),
      findTargetAvailability: vi.fn(async () => ({ boardIds: [boardId], cardIds: [] })),
    });
    const { service } = createService(repository);

    const page = await service.list(tenant, userId, { limit: 2, filter: "all" });

    expect(repository.list).toHaveBeenCalledWith(tenant, userId, {
      limit: 2,
      filter: "all",
      cursor: undefined,
    });
    expect(page.notifications).toHaveLength(2);
    expect(page.notifications[0]?.targetAvailable).toBe(false);
    expect(page.notifications[0]?.data).toEqual({ boardId, cardId });
    expect(page.nextCursor).not.toBeNull();
    expect(page.unreadCount).toBe(3);
  });

  it("passes the decoded cursor and unread filter to the repository", async () => {
    const cursor = { createdAt: now, id: notificationId };
    const repository = createRepository();
    const { service } = createService(repository);

    await service.list(tenant, userId, {
      limit: 20,
      filter: "unread",
      cursor: encodeNotificationCursor(cursor),
    });

    expect(repository.list).toHaveBeenCalledWith(
      tenant,
      userId,
      expect.objectContaining({ cursor, filter: "unread" }),
    );
  });

  it("rejects an invalid cursor", async () => {
    const { service } = createService();

    await expect(
      service.list(tenant, userId, { limit: 20, filter: "all", cursor: "not-a-cursor" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURSOR" });
  });

  it("round-trips a cursor", () => {
    const decoded = decodeNotificationCursor(
      encodeNotificationCursor({ createdAt: now, id: notificationId }),
    );

    expect(decoded?.id).toBe(notificationId);
    expect(decoded?.createdAt.toISOString()).toBe(now.toISOString());
    expect(decodeNotificationCursor(undefined)).toBeUndefined();
  });

  it("treats notifications without a board target as available", async () => {
    const repository = createRepository({
      list: vi.fn(async () => [notification({ data: {} })]),
    });
    const { service } = createService(repository);

    const page = await service.list(tenant, userId, { limit: 20, filter: "all" });

    expect(page.notifications[0]?.targetAvailable).toBe(true);
  });
});

describe("notification read state", () => {
  it("marks one notification read and returns it", async () => {
    const repository = createRepository({
      markRead: vi.fn(async () => notification({ readAt: now })),
      findTargetAvailability: vi.fn(async () => ({ boardIds: [boardId], cardIds: [cardId] })),
    });
    const { service } = createService(repository);

    const updated = await service.markRead(tenant, userId, notificationId);

    expect(repository.markRead).toHaveBeenCalledWith(tenant, userId, notificationId, now);
    expect(updated.readAt).toEqual(now);
    expect(updated.targetAvailable).toBe(true);
  });

  it("returns 404 when another user's notification is marked", async () => {
    const { service } = createService();

    await expect(service.markRead(tenant, userId, notificationId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("marks all read and reads the unread count", async () => {
    const repository = createRepository({
      markAllRead: vi.fn(async () => 4),
      unreadCount: vi.fn(async () => 7),
    });
    const { service } = createService(repository);

    await expect(service.markAllRead(tenant, userId)).resolves.toBe(4);
    await expect(service.unreadCount(tenant, userId)).resolves.toBe(7);
    expect(repository.markAllRead).toHaveBeenCalledWith(tenant, userId, now);
  });
});

describe("notification preferences", () => {
  it("creates defaults before listing", async () => {
    const repository = createRepository();
    const { service } = createService(repository);

    await expect(service.listPreferences(userId)).resolves.toHaveLength(4);
    expect(repository.ensurePreferences).toHaveBeenCalledWith(userId);
  });

  it("creates defaults and applies channel updates", async () => {
    const repository = createRepository();
    const { service } = createService(repository);

    await service.updatePreferences(userId, {
      preferences: [{ type: "mention", email: false }],
    });

    expect(repository.ensurePreferences).toHaveBeenCalledWith(userId);
    expect(repository.updatePreferences).toHaveBeenCalledWith(userId, [
      { type: "mention", email: false },
    ]);
  });
});

describe("notification creation", () => {
  const input = {
    tenant,
    actorId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    userId,
    type: "mention" as const,
    title: "Anda disebut",
    body: "Andi menyebut Anda.",
    data: { boardId, cardId },
    dedupeKey: "comment.mentioned:event-1:user-1",
    email: {
      template: "mention" as const,
      variables: {
        actorName: "Andi",
        cardTitle: "Card",
        boardName: "Board",
        url: "http://localhost:3000/boards/board-1",
      },
    },
  };

  it("creates an in-app notification, publishes an event, and queues email", async () => {
    const { service, events, email, repository } = createService();

    await service.createForUser(input);

    expect(repository.findPreference).toHaveBeenCalledWith(userId, "mention");
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId, dedupeKey: input.dedupeKey, createdAt: now }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "notification.created",
        payload: expect.objectContaining({ userId, type: "mention", boardId, cardId }),
      }),
    );
    expect(email.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "andi@example.com",
        template: "mention",
        locale: "id",
        idempotencyKey: `${input.dedupeKey}:email`,
      }),
    );
  });

  it("uses the recipient locale for the email", async () => {
    const repository = createRepository({
      findUserContact: vi.fn(async () => ({
        id: userId,
        email: "andi@example.com",
        name: "Andi",
        locale: "en",
      })),
    });
    const { service, email } = createService(repository);

    await service.createForUser(input);

    expect(email.enqueue).toHaveBeenCalledWith(expect.objectContaining({ locale: "en" }));
  });

  it("skips duplicate notifications and their email", async () => {
    const repository = createRepository({ create: vi.fn(async () => null) });
    const { service, events, email } = createService(repository);

    await expect(service.createForUser(input)).resolves.toBeNull();
    expect(events.publish).not.toHaveBeenCalled();
    expect(email.enqueue).not.toHaveBeenCalled();
  });

  it("respects an email opt-out while keeping in-app", async () => {
    const repository = createRepository({
      findPreference: vi.fn(async () => ({
        type: "mention" as const,
        inApp: true,
        email: false,
        updatedAt: now,
      })),
    });
    const { service, email } = createService(repository);

    await expect(service.createForUser(input)).resolves.not.toBeNull();
    expect(email.enqueue).not.toHaveBeenCalled();
  });

  it("respects an in-app opt-out while still sending email", async () => {
    const repository = createRepository({
      findPreference: vi.fn(async () => ({
        type: "mention" as const,
        inApp: false,
        email: true,
        updatedAt: now,
      })),
    });
    const { service, email } = createService(repository);

    await expect(service.createForUser(input)).resolves.toBeNull();
    expect(repository.create).not.toHaveBeenCalled();
    expect(email.enqueue).toHaveBeenCalledTimes(1);
  });

  it("does nothing when both channels are disabled", async () => {
    const repository = createRepository({
      findPreference: vi.fn(async () => ({
        type: "mention" as const,
        inApp: false,
        email: false,
        updatedAt: now,
      })),
    });
    const { service, repository: repo, email } = createService(repository);

    await expect(service.createForUser(input)).resolves.toBeNull();
    expect(repo.findUserContact).not.toHaveBeenCalled();
    expect(email.enqueue).not.toHaveBeenCalled();
  });

  it("skips a deleted recipient", async () => {
    const repository = createRepository({ findUserContact: vi.fn(async () => null) });
    const { service, email } = createService(repository);

    await expect(service.createForUser(input)).resolves.toBeNull();
    expect(email.enqueue).not.toHaveBeenCalled();
  });
});
