import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";
import { createSubtaskService } from "../src/modules/subtasks/subtask.service";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type {
  SubtaskParentRecord,
  SubtaskRecord,
  SubtaskServiceRepository,
  SubtaskWithParentRecord,
} from "../src/modules/subtasks/subtask.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const subtaskId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const userId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId,
    membershipId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function parent(overrides: Partial<SubtaskParentRecord> = {}): SubtaskParentRecord {
  return {
    id: cardId,
    boardId,
    listId,
    projectId,
    parentCardId: null,
    isSubtask: false,
    listArchivedAt: null,
    ...overrides,
  };
}

function subtask(overrides: Partial<SubtaskRecord> = {}): SubtaskRecord {
  return {
    id: subtaskId,
    title: "Child",
    completedAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    assignees: [],
    ...overrides,
  };
}

function subtaskWithParent(
  overrides: Partial<SubtaskWithParentRecord> = {},
): SubtaskWithParentRecord {
  return {
    ...subtask(),
    boardId,
    parentCardId: cardId,
    projectId,
    listArchivedAt: null,
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<SubtaskServiceRepository> = {},
): SubtaskServiceRepository {
  return {
    findCard: vi.fn(async () => parent()),
    list: vi.fn(async () => [subtask()]),
    findSubtask: vi.fn(async () => subtaskWithParent()),
    findActiveMember: vi.fn(async () => ({ userId })),
    create: vi.fn(async () => subtask()),
    update: vi.fn(async () => subtask()),
    remove: vi.fn(async () => true),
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

describe("subtask service", () => {
  it("lists subtasks after read authorization", async () => {
    const authorizer = createAuthorizer();
    const service = createSubtaskService({
      repository: createRepository(),
      authorizer,
    });

    await expect(service.list(context("viewer"), cardId)).resolves.toHaveLength(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("returns no subtasks when the requested card is already a subtask", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => parent({ isSubtask: true, parentCardId: cardId })),
    });
    const service = createSubtaskService({ repository, authorizer: createAuthorizer() });

    await expect(service.list(context(), cardId)).resolves.toEqual([]);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it("creates a subtask and publishes card.subtask_created", async () => {
    const events = createEvents();
    const repository = createRepository();
    const service = createSubtaskService({
      repository,
      authorizer: createAuthorizer(),
      events,
    });

    await service.create(context(), cardId, { title: "Child" });

    expect(repository.create).toHaveBeenCalledWith(tenant, parent(), "Child", null);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.subtask_created",
        payload: expect.objectContaining({ parentCardId: cardId, boardId }),
      }),
    );
  });

  it("rejects a subtask of a subtask", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => parent({ isSubtask: true, parentCardId: cardId })),
    });
    const service = createSubtaskService({ repository, authorizer: createAuthorizer() });

    await expect(service.create(context(), cardId, { title: "Nested" })).rejects.toMatchObject({
      status: 400,
      code: "SUBTASK_DEPTH_EXCEEDED",
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("completes a subtask and publishes card.subtask_completed", async () => {
    const now = new Date("2026-03-01T10:00:00Z");
    const events = createEvents();
    const repository = createRepository({
      update: vi.fn(async () => subtask({ completedAt: now })),
    });
    const service = createSubtaskService({
      repository,
      authorizer: createAuthorizer(),
      events,
      now: () => now,
    });

    await service.update(context(), subtaskId, { completed: true });

    expect(repository.update).toHaveBeenCalledWith(tenant, subtaskId, { completedAt: now });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "card.subtask_completed" }),
    );
  });

  it("rejects assignees that are not active members", async () => {
    const repository = createRepository({ findActiveMember: vi.fn(async () => null) });
    const service = createSubtaskService({ repository, authorizer: createAuthorizer() });

    await expect(
      service.update(context(), subtaskId, { assigneeId: userId }),
    ).rejects.toMatchObject({ status: 400, code: "ASSIGNEE_NOT_MEMBER" });
  });

  it("blocks viewers from creating subtasks", async () => {
    const service = createSubtaskService({
      repository: createRepository(),
      authorizer: createAuthorizer(),
    });

    await expect(
      service.create(context("viewer"), cardId, { title: "Nope" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("publishes card.subtask_deleted", async () => {
    const events = createEvents();
    const service = createSubtaskService({
      repository: createRepository(),
      authorizer: createAuthorizer(),
      events,
    });

    await service.remove(context(), subtaskId);

    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "card.subtask_deleted" }),
    );
  });

  it("returns 404 when the parent list is archived", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => parent({ listArchivedAt: new Date() })),
    });
    const service = createSubtaskService({ repository, authorizer: createAuthorizer() });

    await expect(service.list(context(), cardId)).rejects.toMatchObject({ status: 404 });
  });
});
