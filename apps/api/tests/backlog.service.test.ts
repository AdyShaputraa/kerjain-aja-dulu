import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { InvalidMoveBoundsError } from "../src/lib/move-bounds";
import { createBacklogService } from "../src/modules/backlog/backlog.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  BacklogCardContext,
  BacklogServiceRepository,
  BacklogSprintRecord,
} from "../src/modules/backlog/backlog.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const sprintId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-12-13T08:00:00.000Z");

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

function card(overrides: Partial<BacklogCardContext> = {}): BacklogCardContext {
  return {
    id: cardId,
    boardId,
    listId,
    projectId,
    sprintId: null,
    parentCardId: null,
    isSubtask: false,
    type: "task",
    title: "Plan sprint",
    description: null,
    position: "i",
    backlogRank: "000000000001",
    dueDate: null,
    completedAt: null,
    createdById: context().userId,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function sprint(overrides: Partial<BacklogSprintRecord> = {}): BacklogSprintRecord {
  return { id: sprintId, projectId, name: "Sprint 1", status: "planned", ...overrides };
}

function createRepository(
  overrides: Partial<BacklogServiceRepository> = {},
): BacklogServiceRepository {
  return {
    list: vi.fn(async () => []),
    findCardContext: vi.fn(async () => card()),
    findSprint: vi.fn(async () => sprint()),
    assignToSprint: vi.fn(async (_tenant, target, targetSprint) => ({
      ...target,
      sprintId: targetSprint.id,
      backlogRank: null,
    })),
    moveToBacklog: vi.fn(async (_tenant, target) => ({
      ...target,
      sprintId: null,
      backlogRank: "000000000002",
    })),
    reorder: vi.fn(async (_tenant, target) => ({
      ...target,
      backlogRank: "000000000003",
    })),
    ...overrides,
  };
}

function createAuthorizer(allow = true): ProjectAuthorizer {
  return {
    resolve: vi.fn(async (actor, id) => ({
      projectId: id,
      effective: { role: actor.role, source: "organization" as const },
    })),
    authorize: vi.fn(async (actor, id, action: RbacAction) => {
      if (!allow || !can(actor.role, action)) {
        throw new AppError(403, "Forbidden", "No permission.", { code: "FORBIDDEN" });
      }

      return { projectId: id, effective: { role: actor.role, source: "organization" as const } };
    }),
  };
}

function createEvents(): DomainEventPublisher {
  return { publish: vi.fn() };
}

function setup(
  repository: BacklogServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return {
    service: createBacklogService({ repository, authorizer, events }),
    repository,
    events,
  };
}

describe("backlog service", () => {
  it("assigns a card to a sprint and publishes card.sprint_changed", async () => {
    const { service, events } = setup();

    const updated = await service.assignToSprint(context(), cardId, sprintId);

    expect(updated.sprintId).toBe(sprintId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.sprint_changed",
        payload: expect.objectContaining({ sprintId, fromSprintId: null }),
      }),
    );
  });

  it("rejects subtasks from entering a sprint", async () => {
    const { service } = setup(
      createRepository({
        findCardContext: vi.fn(async () => card({ parentCardId: "parent", isSubtask: true })),
      }),
    );

    await expect(service.assignToSprint(context(), cardId, sprintId)).rejects.toMatchObject({
      status: 400,
      code: "SUBTASK_NOT_BACKLOG",
    });
  });

  it("rejects a sprint from another project", async () => {
    const { service } = setup(
      createRepository({ findSprint: vi.fn(async () => sprint({ projectId: "other" })) }),
    );

    await expect(service.assignToSprint(context(), cardId, sprintId)).rejects.toMatchObject({
      status: 400,
      code: "SPRINT_PROJECT_MISMATCH",
    });
  });

  it("rejects a completed sprint", async () => {
    const { service } = setup(
      createRepository({ findSprint: vi.fn(async () => sprint({ status: "completed" })) }),
    );

    await expect(service.assignToSprint(context(), cardId, sprintId)).rejects.toMatchObject({
      status: 409,
      code: "SPRINT_CLOSED",
    });
  });

  it("moves a sprint card back into the backlog", async () => {
    const { service, repository } = setup(
      createRepository({
        findCardContext: vi.fn(async () => card({ sprintId, backlogRank: null })),
      }),
    );

    const updated = await service.moveToBacklog(context(), cardId);

    expect(repository.moveToBacklog).toHaveBeenCalled();
    expect(updated.sprintId).toBeNull();
  });

  it("rejects reorder for a sprint card", async () => {
    const { service } = setup(
      createRepository({ findCardContext: vi.fn(async () => card({ sprintId })) }),
    );

    await expect(
      service.reorder(context(), cardId, { beforeId: null, afterId: null }),
    ).rejects.toMatchObject({ status: 400, code: "CARD_NOT_IN_BACKLOG" });
  });

  it("maps invalid anchor errors to a 400 validation problem", async () => {
    const { service } = setup(
      createRepository({
        reorder: vi.fn(async () => {
          throw new InvalidMoveBoundsError("anchor_not_found");
        }),
      }),
    );

    await expect(
      service.reorder(context(), cardId, { beforeId: "other", afterId: null }),
    ).rejects.toMatchObject({
      status: 400,
      code: "INVALID_MOVE_BOUNDS",
    });
  });

  it("publishes card.backlog_reordered with the new rank", async () => {
    const { service, events } = setup();

    await service.reorder(context(), cardId, { beforeId: null, afterId: null });

    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.backlog_reordered",
        payload: expect.objectContaining({ backlogRank: "000000000003" }),
      }),
    );
  });

  it("rejects viewers from changing sprint assignment", async () => {
    const { service } = setup(createRepository(), createAuthorizer(false));

    await expect(service.assignToSprint(context("viewer"), cardId, sprintId)).rejects.toMatchObject(
      { status: 403 },
    );
  });
});
