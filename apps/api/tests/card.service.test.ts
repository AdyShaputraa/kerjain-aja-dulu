import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { InvalidMoveBoundsError } from "../src/lib/move-bounds";
import { createCardService } from "../src/modules/cards/card.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  CardDetailRecord,
  CardListRecord,
  CardRecord,
  CardServiceRepository,
  CardWithListRecord,
} from "../src/modules/cards/card.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const otherListId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function list(overrides: Partial<CardListRecord> = {}): CardListRecord {
  return { id: listId, boardId, projectId, archivedAt: null, ...overrides };
}

function card(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    id: cardId,
    boardId,
    listId,
    sprintId: null,
    parentCardId: null,
    isSubtask: false,
    type: "task",
    title: "Write tests",
    description: null,
    position: "i",
    backlogRank: "000000000001",
    dueDate: null,
    completedAt: null,
    createdById: context().userId,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function cardWithList(overrides: Partial<CardWithListRecord> = {}): CardWithListRecord {
  return { ...card(), projectId, listArchivedAt: null, ...overrides };
}

function cardDetail(): CardDetailRecord {
  return {
    ...cardWithList(),
    labels: [],
    assignees: [],
    checklistItems: [],
    subtasks: [],
    customFields: [],
  };
}

function createRepository(overrides: Partial<CardServiceRepository> = {}): CardServiceRepository {
  return {
    findList: vi.fn(async () => list()),
    list: vi.fn(async () => [card()]),
    findById: vi.fn(async () => cardWithList()),
    findDetail: vi.fn(async () => cardDetail()),
    findActiveMember: vi.fn(async () => ({ userId: context().userId })),
    setAssignees: vi.fn(async () => cardDetail()),
    addAssignee: vi.fn(async () => cardDetail()),
    removeAssignee: vi.fn(async () => cardDetail()),
    create: vi.fn(async (_tenant, targetList, userId, input) => ({
      ...card(),
      listId: targetList.id,
      createdById: userId,
      ...input,
    })),
    update: vi.fn(async (_tenant, _cardId, input) => ({ ...card(), ...input })),
    softDelete: vi.fn(async () => true),
    move: vi.fn(async (_tenant, _cardId, targetListId) => ({ ...card(), listId: targetListId })),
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

function createEvents(): DomainEventPublisher {
  return { publish: vi.fn() };
}

function createService(
  repository: CardServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return createCardService({ repository, authorizer, events });
}

describe("card service", () => {
  it("lists cards in an active list after read authorization", async () => {
    const authorizer = createAuthorizer();
    const repository = createRepository();
    const service = createService(repository, authorizer);

    await expect(service.list(context("viewer"), listId)).resolves.toEqual([card()]);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
    expect(repository.list).toHaveBeenCalledWith(tenant, listId);
  });

  it("hides archived lists", async () => {
    const repository = createRepository({
      findList: vi.fn(async () => list({ archivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.list(context(), listId)).rejects.toMatchObject({ status: 404 });
    expect(repository.list).not.toHaveBeenCalled();
  });

  it("creates a card with normalized fields and publishes card.created", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);
    const dueDate = "2026-02-01T00:00:00.000Z";

    const created = await service.create(context(), listId, {
      title: "Ship it",
      description: "  Details  ",
      dueDate,
    });

    expect(repository.create).toHaveBeenCalledWith(tenant, list(), context().userId, {
      title: "Ship it",
      description: "Details",
      type: "task",
      dueDate: new Date(dueDate),
    });
    expect(created.listId).toBe(listId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.created",
        payload: expect.objectContaining({
          entityId: cardId,
          boardId,
          projectId,
          listId,
        }),
      }),
    );
  });

  it("stores an empty description as null", async () => {
    const repository = createRepository();
    const service = createService(repository);

    await service.create(context(), listId, { title: "Card", description: "   " });

    expect(repository.create).toHaveBeenCalledWith(
      tenant,
      list(),
      context().userId,
      expect.objectContaining({ description: null }),
    );
  });

  it("blocks viewers from creating cards", async () => {
    const service = createService();

    await expect(
      service.create(context("viewer"), listId, { title: "Card" }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("updates card fields and publishes card.updated", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    await service.update(context(), cardId, { title: "Renamed", dueDate: null });

    expect(repository.update).toHaveBeenCalledWith(tenant, cardId, {
      title: "Renamed",
      dueDate: null,
    });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.updated",
        payload: expect.objectContaining({ entityId: cardId, fields: ["title", "dueDate"] }),
      }),
    );
  });

  it("returns 404 when the card list is archived", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => cardWithList({ listArchivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.update(context(), cardId, { title: "Nope" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("moves a card across lists on the same board and publishes card.moved", async () => {
    const repository = createRepository({
      findList: vi.fn(async () => list({ id: otherListId })),
    });
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);
    const beforeId = "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

    const moved = await service.move(context(), cardId, { listId: otherListId, beforeId });

    expect(repository.move).toHaveBeenCalledWith(tenant, cardId, otherListId, {
      beforeId,
      afterId: null,
    });
    expect(moved.listId).toBe(otherListId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.moved",
        payload: expect.objectContaining({
          entityId: cardId,
          fromListId: listId,
          listId: otherListId,
        }),
      }),
    );
  });

  it("rejects moving a card to a list on another board", async () => {
    const repository = createRepository({
      findList: vi.fn(async () => list({ boardId: "ef0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" })),
    });
    const service = createService(repository);

    await expect(service.move(context(), cardId, { listId: otherListId })).rejects.toMatchObject({
      status: 400,
      code: "TARGET_LIST_MISMATCH",
    });
    expect(repository.move).not.toHaveBeenCalled();
  });

  it("rejects moving a card to an archived list", async () => {
    const repository = createRepository({
      findList: vi.fn(async () => list({ id: otherListId, archivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.move(context(), cardId, { listId: otherListId })).rejects.toMatchObject({
      status: 400,
      code: "TARGET_LIST_ARCHIVED",
    });
  });

  it("maps invalid move bounds to a validation error", async () => {
    const repository = createRepository({
      move: vi.fn(async () => {
        throw new InvalidMoveBoundsError("anchor_in_other_collection");
      }),
    });
    const service = createService(repository);

    await expect(service.move(context(), cardId, { listId })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_MOVE_BOUNDS",
      errors: [expect.objectContaining({ path: "beforeId" })],
    });
  });

  it("maps position exhaustion to a conflict", async () => {
    const repository = createRepository({
      move: vi.fn(async () => {
        throw Object.assign(new Error("full"), { name: "PositionExhaustedError" });
      }),
    });
    const service = createService(repository);

    await expect(service.move(context(), cardId, { listId })).rejects.toMatchObject({
      status: 409,
      code: "POSITION_CONFLICT",
    });
  });

  it("soft deletes a card and publishes card.deleted", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    await service.remove(context(), cardId);

    expect(repository.softDelete).toHaveBeenCalledWith(tenant, cardId, expect.any(Date));
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.deleted",
        payload: expect.objectContaining({ entityId: cardId }),
      }),
    );
  });

  it("returns 404 when the card disappears before deletion", async () => {
    const repository = createRepository({ softDelete: vi.fn(async () => false) });
    const service = createService(repository);

    await expect(service.remove(context(), cardId)).rejects.toMatchObject({ status: 404 });
  });

  it("returns card details after read authorization", async () => {
    const authorizer = createAuthorizer();
    const repository = createRepository();
    const service = createService(repository, authorizer);

    await expect(service.detail(context("viewer"), cardId)).resolves.toMatchObject({
      id: cardId,
      labels: [],
      assignees: [],
      checklistItems: [],
      subtasks: [],
    });
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("hides details of cards on archived lists", async () => {
    const repository = createRepository({
      findDetail: vi.fn(async () => ({ ...cardDetail(), listArchivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.detail(context(), cardId)).rejects.toMatchObject({ status: 404 });
  });

  it("rejects moving a subtask on the board", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => cardWithList({ parentCardId: cardId, isSubtask: true })),
    });
    const service = createService(repository);

    await expect(service.move(context(), cardId, { listId })).rejects.toMatchObject({
      status: 400,
      code: "SUBTASK_NOT_MOVEABLE",
    });
  });

  it("replaces assignees and publishes add and remove events", async () => {
    const current = cardDetail();
    current.assignees = [
      {
        userId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        name: null,
        email: "a@x.test",
        createdAt: new Date(),
      },
      {
        userId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        name: null,
        email: "b@x.test",
        createdAt: new Date(),
      },
    ];
    const updated = cardDetail();
    updated.assignees = [
      {
        userId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        name: null,
        email: "a@x.test",
        createdAt: new Date(),
      },
      {
        userId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        name: null,
        email: "c@x.test",
        createdAt: new Date(),
      },
    ];
    const events = createEvents();
    const repository = createRepository({
      findDetail: vi.fn(async () => current),
      setAssignees: vi.fn(async () => updated),
    });
    const service = createService(repository, createAuthorizer(), events);

    const result = await service.setAssignees(context(), cardId, {
      userIds: updated.assignees.map((assignee) => assignee.userId),
    });

    expect(result.assignees).toHaveLength(2);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.assignee_added",
        payload: expect.objectContaining({ userId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" }),
      }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.assignee_removed",
        payload: expect.objectContaining({ userId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" }),
      }),
    );
  });

  it("rejects assignees that are not active organization members", async () => {
    const repository = createRepository({ findActiveMember: vi.fn(async () => null) });
    const service = createService(repository);

    await expect(
      service.addAssignee(context(), cardId, "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e"),
    ).rejects.toMatchObject({ status: 400, code: "ASSIGNEE_NOT_MEMBER" });
    expect(repository.addAssignee).not.toHaveBeenCalled();
  });
});
