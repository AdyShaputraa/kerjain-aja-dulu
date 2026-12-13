import { describe, expect, it, vi } from "vitest";

import { createNotificationConsumer } from "../src/modules/notifications/notification.consumer";

import type { DomainEvent, DomainEventBus } from "../src/lib/domain-events";
import type {
  NotificationCardContext,
  NotificationServiceRepository,
} from "../src/modules/notifications/notification.repository";
import type { NotificationService } from "../src/modules/notifications/notification.service";
import type {
  ProjectAuthorizer,
  ProjectAuthorization,
} from "../src/modules/rbac/project-authorization";

const organizationId = "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const actorId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const recipientId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const otherId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-12-13T08:00:00.000Z");

function card(overrides: Partial<NotificationCardContext> = {}): NotificationCardContext {
  return {
    cardId,
    title: "Fix login",
    boardId,
    boardName: "Roadmap",
    projectId,
    listArchivedAt: null,
    assignees: [recipientId, otherId],
    ...overrides,
  };
}

function event(overrides: Partial<DomainEvent> = {}): DomainEvent {
  return {
    id: "event-1",
    name: "comment.mentioned",
    occurredAt: now.toISOString(),
    organizationId,
    actorId,
    payload: { entityId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", cardId, userId: recipientId },
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<NotificationServiceRepository> = {},
): NotificationServiceRepository {
  return {
    list: vi.fn(async () => []),
    unreadCount: vi.fn(async () => 0),
    markRead: vi.fn(async () => null),
    markAllRead: vi.fn(async () => 0),
    create: vi.fn(async () => null),
    findTargetAvailability: vi.fn(async () => ({ boardIds: [], cardIds: [] })),
    ensurePreferences: vi.fn(async () => []),
    updatePreferences: vi.fn(async () => []),
    findPreference: vi.fn(async () => null),
    findUserContact: vi.fn(async (id) => ({
      id,
      email: `${id}@example.com`,
      name: id === actorId ? "Andi" : "Sari",
      locale: "id",
    })),
    findCardContext: vi.fn(async () => card()),
    findSprintContext: vi.fn(async () => null),
    findMembershipRole: vi.fn(async () => "member"),
    listDueSoonCandidates: vi.fn(async () => []),
    ...overrides,
  };
}

function createAuthorizer(allow = true): ProjectAuthorizer {
  const authorization = (projectId: string): ProjectAuthorization => ({
    projectId,
    effective: { role: "member", source: "organization" },
  });

  return {
    resolve: vi.fn(async (_actor, id) => authorization(id)),
    authorize: vi.fn(async (_actor, id) => {
      if (!allow) {
        throw Object.assign(new Error("Forbidden"), { status: 403 });
      }

      return authorization(id);
    }),
  };
}

function createService(): NotificationService {
  return {
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    unreadCount: vi.fn(),
    listPreferences: vi.fn(),
    updatePreferences: vi.fn(),
    createForUser: vi.fn(async () => null),
  } as unknown as NotificationService;
}

function createConsumer(
  overrides: {
    repository?: NotificationServiceRepository;
    service?: NotificationService;
    authorizer?: ProjectAuthorizer;
    events?: DomainEventBus;
  } = {},
) {
  const repository = overrides.repository ?? createRepository();
  const service = overrides.service ?? createService();
  const consumer = createNotificationConsumer({
    repository,
    service,
    authorizer: overrides.authorizer ?? createAuthorizer(),
    appUrl: "http://localhost:3000/",
    logger: { warn: vi.fn() },
    now: () => now,
    ...(overrides.events ? { events: overrides.events } : {}),
  });

  return { consumer, repository, service };
}

describe("notification consumer", () => {
  it("creates a mention notification for the mentioned member", async () => {
    const { consumer, service } = createConsumer();

    await consumer.handle(event());

    expect(service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: recipientId,
        actorId,
        type: "mention",
        title: expect.stringContaining("Fix login"),
        dedupeKey: `comment.mentioned:event-1:${recipientId}`,
        email: expect.objectContaining({ template: "mention" }),
      }),
    );
    expect(service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          boardId,
          cardId,
          url: `http://localhost:3000/boards/${boardId}`,
        }),
      }),
    );
  });

  it("does not notify the actor about their own mention", async () => {
    const { consumer, service } = createConsumer();

    await consumer.handle(event({ payload: { entityId: cardId, cardId, userId: actorId } }));

    expect(service.createForUser).not.toHaveBeenCalled();
  });

  it("skips a recipient without board access", async () => {
    const { consumer, service } = createConsumer({ authorizer: createAuthorizer(false) });

    await consumer.handle(event());

    expect(service.createForUser).not.toHaveBeenCalled();
  });

  it("skips archived lists and deleted cards", async () => {
    const archived = createConsumer({
      repository: createRepository({
        findCardContext: vi.fn(async () => card({ listArchivedAt: now })),
      }),
    });

    await archived.consumer.handle(event());

    expect(archived.service.createForUser).not.toHaveBeenCalled();

    const missing = createConsumer({
      repository: createRepository({ findCardContext: vi.fn(async () => null) }),
    });

    await missing.consumer.handle(event());

    expect(missing.service.createForUser).not.toHaveBeenCalled();
  });

  it("creates comment notifications for assignees except the author and mentions", async () => {
    const { consumer, service } = createConsumer();

    await consumer.handle(
      event({
        name: "comment.created",
        payload: { entityId: cardId, cardId, mentions: [recipientId, otherId] },
      }),
    );

    expect(service.createForUser).toHaveBeenCalledTimes(0);

    const onlyRecipient = createConsumer({
      repository: createRepository({
        findCardContext: vi.fn(async () => card({ assignees: [recipientId, otherId, actorId] })),
      }),
    });

    await onlyRecipient.consumer.handle(
      event({
        name: "comment.created",
        payload: { entityId: cardId, cardId, mentions: [otherId] },
      }),
    );

    expect(onlyRecipient.service.createForUser).toHaveBeenCalledTimes(1);
    expect(onlyRecipient.service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({ userId: recipientId, type: "comment" }),
    );
  });

  it("creates an assignment notification", async () => {
    const { consumer, service } = createConsumer();

    await consumer.handle(
      event({
        id: "event-assign",
        name: "card.assignee_added",
        payload: { entityId: cardId, cardId, userId: recipientId },
      }),
    );

    expect(service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({ userId: recipientId, type: "assignment" }),
    );
  });

  it("delivers due date notifications to the assignee even when they are the actor", async () => {
    const { consumer, service } = createConsumer();

    await consumer.handle(
      event({
        id: "event-due",
        name: "card.due_soon",
        actorId: recipientId,
        payload: {
          entityId: cardId,
          cardId,
          userId: recipientId,
          dueDate: "2026-12-14T00:00:00.000Z",
          cardTitle: "Fix login",
          boardName: "Roadmap",
        },
      }),
    );

    expect(service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: recipientId,
        type: "due_date",
        dedupeKey: expect.stringContaining(":2026-12-14T00:00:00.000Z"),
        data: expect.objectContaining({ dueDate: "2026-12-14T00:00:00.000Z" }),
      }),
    );
  });

  it("notifies sprint assignees when a sprint starts", async () => {
    const sprintId = "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
    const { consumer, service } = createConsumer({
      repository: createRepository({
        findSprintContext: vi.fn(async () => ({
          sprintId,
          name: "Sprint 1",
          projectId,
          projectName: "Roadmap",
          assignees: [recipientId, actorId],
        })),
      }),
    });

    await consumer.handle(
      event({
        name: "sprint.started",
        payload: {
          entityId: sprintId,
          sprintId,
          projectId,
          version: now.toISOString(),
          status: "active",
          name: "Sprint 1",
        },
      }),
    );

    expect(service.createForUser).toHaveBeenCalledTimes(1);
    expect(service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: recipientId,
        type: "sprint",
        title: "Sprint 1 dimulai",
        data: expect.objectContaining({
          projectId,
          sprintId,
          url: `http://localhost:3000/projects/${projectId}/sprints`,
        }),
        email: expect.objectContaining({ template: "sprint" }),
      }),
    );
  });

  it("notifies card assignees when a card enters a sprint", async () => {
    const sprintId = "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
    const { consumer, service } = createConsumer();

    await consumer.handle(
      event({
        name: "card.sprint_changed",
        payload: {
          entityId: cardId,
          cardId,
          boardId,
          projectId,
          sprintId,
          fromSprintId: null,
          sprintName: "Sprint 1",
          cardTitle: "Fix login",
        },
      }),
    );

    expect(service.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: recipientId,
        type: "sprint",
        title: "Fix login dipindahkan ke Sprint 1",
        data: expect.objectContaining({
          boardId,
          cardId,
          sprintId,
          url: `http://localhost:3000/projects/${projectId}/sprints`,
        }),
      }),
    );
  });

  it("ignores unknown events and events without a card", async () => {
    const { consumer, service } = createConsumer();

    await consumer.handle(event({ name: "card.created" }));
    await consumer.handle(event({ payload: {} }));

    expect(service.createForUser).not.toHaveBeenCalled();
  });

  it("subscribes once and unsubscribes", () => {
    const unsubscribe = vi.fn();
    const subscribe = vi.fn(() => unsubscribe);
    const events: Pick<DomainEventBus, "subscribe"> = { subscribe };
    const { consumer } = createConsumer({ events: events as DomainEventBus });

    const stop = consumer.start();

    expect(subscribe).toHaveBeenCalledTimes(7);
    expect(consumer.start()).toBe(stop);
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(7);
  });
});
