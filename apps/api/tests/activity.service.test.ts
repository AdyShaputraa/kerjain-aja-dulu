import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { mapDomainEventToActivity } from "../src/modules/activities/activity.consumer";
import {
  decodeActivityCursor,
  encodeActivityCursor,
  createActivityService,
} from "../src/modules/activities/activity.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEvent } from "../src/lib/domain-events";
import type {
  ActivityBoardRecord,
  ActivityCardRecord,
  ActivityRecord,
  ActivityServiceRepository,
} from "../src/modules/activities/activity.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const actorId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: actorId,
    membershipId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function card(overrides: Partial<ActivityCardRecord> = {}): ActivityCardRecord {
  return { id: cardId, boardId, projectId, listArchivedAt: null, ...overrides };
}

function board(): ActivityBoardRecord {
  return { id: boardId, projectId };
}

function activity(index = 0, overrides: Partial<ActivityRecord> = {}): ActivityRecord {
  return {
    id: `9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d${String(index).padStart(2, "0")}`,
    verb: "card.updated",
    entityType: "card",
    entityId: cardId,
    boardId,
    sprintId: null,
    cardId,
    metadata: {},
    createdAt: new Date(`2026-01-0${index + 1}T00:00:00Z`),
    actor: { id: actorId, name: "Actor", email: "actor@example.com" },
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<ActivityServiceRepository> = {},
): ActivityServiceRepository {
  return {
    findCard: vi.fn(async () => card()),
    findBoard: vi.fn(async () => board()),
    findSprint: vi.fn(async () => ({ id: cardId, projectId })),
    listByBoard: vi.fn(async () => [activity(0)]),
    listBySprint: vi.fn(async () => [activity(0)]),
    listByCard: vi.fn(async () => [activity(0)]),
    record: vi.fn(async () => undefined),
    ...overrides,
  };
}

function createAuthorizer(): ProjectAuthorizer {
  return {
    resolve: vi.fn(async (actor, id) => ({
      projectId: id,
      effective: { role: actor.role, source: "organization" as const },
    })),
    authorize: vi.fn(async (actor, id, action: RbacAction) => {
      if (!can(actor.role, action)) {
        throw new AppError(403, "Forbidden", "No permission.", { code: "FORBIDDEN" });
      }

      return { projectId: id, effective: { role: actor.role, source: "organization" as const } };
    }),
  };
}

function createService(
  repository: ActivityServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
) {
  return createActivityService({ repository, authorizer });
}

function event(overrides: Partial<DomainEvent> = {}): DomainEvent {
  return {
    id: "event-1",
    name: "card.updated",
    occurredAt: "2026-01-01T00:00:00.000Z",
    organizationId: tenant.organizationId,
    actorId,
    payload: {
      entityId: cardId,
      boardId,
      projectId,
      cardId,
      fields: ["title"],
    },
    ...overrides,
  };
}

describe("activity service", () => {
  it("lists card activity after read authorization", async () => {
    const authorizer = createAuthorizer();
    const service = createService(createRepository(), authorizer);

    const page = await service.listForCard(context("viewer"), cardId, { limit: 20 });

    expect(page.activities).toHaveLength(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("returns a cursor for the next page", async () => {
    const rows = [activity(0), activity(1), activity(2)];
    const service = createService(createRepository({ listByCard: vi.fn(async () => rows) }));

    const page = await service.listForCard(context(), cardId, { limit: 2 });

    expect(page.activities.map((entry) => entry.id)).toEqual([rows[0]?.id, rows[1]?.id]);
    expect(page.nextCursor).toEqual(expect.any(String));
    expect(decodeActivityCursor(page.nextCursor ?? undefined)).toEqual({
      createdAt: rows[1]?.createdAt,
      id: rows[1]?.id,
    });
  });

  it("rejects an invalid cursor", async () => {
    const service = createService();

    await expect(
      service.listForCard(context(), cardId, { limit: 20, cursor: "not-a-cursor" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURSOR" });
  });

  it("round-trips cursors", () => {
    const cursor = { createdAt: new Date("2026-01-01T00:00:00Z"), id: cardId };

    expect(decodeActivityCursor(encodeActivityCursor(cursor))).toEqual(cursor);
  });

  it("lists board activity for viewers", async () => {
    const service = createService();

    await expect(
      service.listForBoard(context("viewer"), boardId, { limit: 50 }),
    ).resolves.toMatchObject({ activities: expect.any(Array) });
  });

  it("hides activity for archived cards", async () => {
    const service = createService(
      createRepository({ findCard: vi.fn(async () => card({ listArchivedAt: new Date() })) }),
    );

    await expect(service.listForCard(context(), cardId, { limit: 20 })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("activity event mapping", () => {
  it("maps card events to the card and board timeline", () => {
    const mapped = mapDomainEventToActivity(event());

    expect(mapped).toMatchObject({
      eventId: "event-1",
      organizationId: tenant.organizationId,
      boardId,
      cardId,
      actorId,
      verb: "card.updated",
      entityType: "card",
      entityId: cardId,
      metadata: { fields: ["title"] },
    });
  });

  it("maps comments without storing the comment body", () => {
    const mapped = mapDomainEventToActivity(
      event({
        name: "comment.created",
        payload: {
          entityId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
          boardId,
          projectId,
          cardId,
          body: "secret discussion",
          mentions: [actorId],
          authorId: actorId,
        },
      }),
    );

    expect(mapped).toMatchObject({
      cardId,
      entityType: "comment",
      metadata: { mentions: [actorId] },
    });
    expect(mapped?.metadata).not.toHaveProperty("body");
  });

  it("maps subtask events onto the parent card", () => {
    const subtaskId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d99";
    const mapped = mapDomainEventToActivity(
      event({
        name: "card.subtask_completed",
        payload: {
          entityId: subtaskId,
          boardId,
          projectId,
          parentCardId: cardId,
        },
      }),
    );

    expect(mapped).toMatchObject({
      cardId,
      entityId: subtaskId,
      metadata: { subtaskId, parentCardId: cardId },
    });
  });

  it("maps sprint events to the sprint timeline without a board", () => {
    const sprintId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d77";
    const mapped = mapDomainEventToActivity(
      event({
        name: "sprint.started",
        payload: {
          entityId: sprintId,
          projectId,
          sprintId,
          version: "2026-01-01T00:00:00.000Z",
          status: "active",
          name: "Sprint 1",
        },
      }),
    );

    expect(mapped).toMatchObject({
      boardId: null,
      sprintId,
      cardId: null,
      verb: "sprint.started",
      entityType: "sprint",
      entityId: sprintId,
      metadata: { status: "active", name: "Sprint 1" },
    });
  });

  it("maps card sprint changes onto the board and sprint", () => {
    const sprintId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d77";
    const mapped = mapDomainEventToActivity(
      event({
        name: "card.sprint_changed",
        payload: {
          entityId: cardId,
          boardId,
          projectId,
          cardId,
          sprintId,
          fromSprintId: null,
          sprintName: "Sprint 1",
        },
      }),
    );

    expect(mapped).toMatchObject({
      boardId,
      sprintId,
      cardId,
      verb: "card.sprint_changed",
      metadata: { sprintId, sprintName: "Sprint 1" },
    });
  });

  it("skips project-level and favorite events", () => {
    expect(
      mapDomainEventToActivity(
        event({
          name: "project.updated",
          payload: { entityId: projectId, version: "2026-01-01T00:00:00.000Z" },
        }),
      ),
    ).toBeNull();
    expect(mapDomainEventToActivity(event({ name: "board.favorited" }))).toBeNull();
  });
});
