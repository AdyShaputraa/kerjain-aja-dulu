import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { InvalidMoveBoundsError } from "../src/lib/move-bounds";
import { createListService } from "../src/modules/lists/list.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  ListRecord,
  ListServiceRepository,
  ListWithBoardRecord,
} from "../src/modules/lists/list.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function list(overrides: Partial<ListRecord> = {}): ListRecord {
  return {
    id: listId,
    boardId,
    name: "Todo",
    position: "i",
    archivedAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function listWithBoard(overrides: Partial<ListWithBoardRecord> = {}): ListWithBoardRecord {
  return { ...list(), projectId, ...overrides };
}

function createRepository(overrides: Partial<ListServiceRepository> = {}): ListServiceRepository {
  return {
    findBoard: vi.fn(async () => ({ id: boardId, projectId })),
    list: vi.fn(async () => [list()]),
    findById: vi.fn(async () => listWithBoard()),
    create: vi.fn(async (_tenant, board, input) => ({ ...list(), boardId: board, ...input })),
    update: vi.fn(async (_tenant, _listId, input) => ({ ...list(), ...input })),
    archive: vi.fn(async () => true),
    move: vi.fn(async () => ({ ...list(), position: "m" })),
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
  repository: ListServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return createListService({ repository, authorizer, events });
}

describe("list service", () => {
  it("lists active lists after authorizing board read access", async () => {
    const repository = createRepository();
    const authorizer = createAuthorizer();
    const service = createService(repository, authorizer);

    await expect(service.list(context("viewer"), boardId)).resolves.toEqual([list()]);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
    expect(repository.list).toHaveBeenCalledWith(tenant, boardId);
  });

  it("returns 404 when the board is missing or belongs to another tenant", async () => {
    const repository = createRepository({ findBoard: vi.fn(async () => null) });
    const service = createService(repository);

    await expect(service.list(context(), boardId)).rejects.toMatchObject({ status: 404 });
    expect(repository.list).not.toHaveBeenCalled();
  });

  it("creates a list at the end and publishes list.created", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    const created = await service.create(context(), boardId, { name: " Doing " });

    expect(repository.create).toHaveBeenCalledWith(tenant, boardId, { name: " Doing " });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "list.created",
        organizationId: tenant.organizationId,
        payload: expect.objectContaining({
          entityId: created.id,
          boardId,
          projectId,
        }),
      }),
    );
  });

  it("blocks viewers from creating lists", async () => {
    const service = createService();

    await expect(
      service.create(context("viewer"), boardId, { name: "Todo" }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("updates a list name and publishes list.updated", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    await service.update(context(), listId, { name: "In progress" });

    expect(repository.update).toHaveBeenCalledWith(tenant, listId, { name: "In progress" });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "list.updated",
        payload: expect.objectContaining({ entityId: listId, fields: ["name"] }),
      }),
    );
  });

  it("hides archived lists from update and move operations", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => listWithBoard({ archivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.update(context(), listId, { name: "Nope" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.move(context(), listId, {})).rejects.toMatchObject({ status: 404 });
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("moves a list and publishes list.moved", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);
    const beforeId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

    const moved = await service.move(context(), listId, { beforeId });

    expect(repository.move).toHaveBeenCalledWith(tenant, listId, boardId, {
      beforeId,
      afterId: null,
    });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "list.moved",
        payload: expect.objectContaining({ entityId: listId, beforeId, afterId: null }),
      }),
    );
    expect(moved.position).toBe("m");
  });

  it("maps invalid move bounds to an RFC 7807 validation error", async () => {
    const repository = createRepository({
      move: vi.fn(async () => {
        throw new InvalidMoveBoundsError("anchor_not_found");
      }),
    });
    const service = createService(repository);

    await expect(service.move(context(), listId, {})).rejects.toMatchObject({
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

    await expect(service.move(context(), listId, {})).rejects.toMatchObject({
      status: 409,
      code: "POSITION_CONFLICT",
    });
  });

  it("archives a list once and publishes list.archived", async () => {
    const repository = createRepository();
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    await service.archive(context(), listId);

    expect(repository.archive).toHaveBeenCalledWith(tenant, listId, expect.any(Date));
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "list.archived",
        payload: expect.objectContaining({ entityId: listId }),
      }),
    );
  });

  it("does not write or publish when the list is already archived", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => listWithBoard({ archivedAt: new Date() })),
    });
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    await service.archive(context(), listId);

    expect(repository.archive).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });

  it("returns 404 when archiving a missing list", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createService(repository);

    await expect(service.archive(context(), listId)).rejects.toMatchObject({ status: 404 });
  });
});
