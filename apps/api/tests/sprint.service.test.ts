import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";
import { createSprintService } from "../src/modules/sprints/sprint.service";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type {
  SprintProjectRecord,
  SprintRecord,
  SprintServiceRepository,
} from "../src/modules/sprints/sprint.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const sprintId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-12-13T08:00:00.000Z");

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

function project(overrides: Partial<SprintProjectRecord> = {}): SprintProjectRecord {
  return { id: projectId, name: "Roadmap", archivedAt: null, ...overrides };
}

function sprint(overrides: Partial<SprintRecord> = {}): SprintRecord {
  return {
    id: sprintId,
    projectId,
    name: "Sprint 1",
    goal: "Ship sprint planning",
    startDate: null,
    endDate: null,
    status: "planned",
    cardCount: 0,
    createdById: context().userId,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<SprintServiceRepository> = {},
): SprintServiceRepository {
  return {
    findProject: vi.fn(async () => project()),
    list: vi.fn(async () => [sprint()]),
    findById: vi.fn(async () => sprint()),
    findActive: vi.fn(async () => null),
    create: vi.fn(async () => sprint()),
    update: vi.fn(async (_tenant, _id, input) => ({ ...sprint(), ...input })),
    deletePlanned: vi.fn(async () => true),
    start: vi.fn(async (_tenant, _id, input) => ({
      ...sprint(),
      status: "active" as const,
      startDate: input.startDate,
      endDate: input.endDate,
    })),
    complete: vi.fn(async () => ({
      sprint: sprint({ status: "completed", endDate: now }),
      carriedOver: 2,
      targetSprintId: null,
    })),
    board: vi.fn(async () => ({
      sprint: sprint(),
      boards: [],
      lists: [],
      cards: [],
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
  repository: SprintServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return {
    service: createSprintService({
      repository,
      authorizer,
      events,
      now: () => now,
    }),
    repository,
    authorizer,
    events,
  };
}

describe("sprint service", () => {
  it("lists sprints after authorizing the project", async () => {
    const { service, repository } = setup();

    await expect(service.list(context(), projectId)).resolves.toHaveLength(1);
    expect(repository.findProject).toHaveBeenCalledWith(tenant, projectId);
  });

  it("returns 404 for a project outside the tenant", async () => {
    const { service } = setup(createRepository({ findProject: vi.fn(async () => null) }));

    await expect(service.list(context(), projectId)).rejects.toMatchObject({ status: 404 });
  });

  it("creates a planned sprint and publishes sprint.created", async () => {
    const { service, events } = setup();

    await service.create(context(), projectId, {
      name: "Sprint 1",
      goal: "Ship",
      startDate: "2026-12-14",
      endDate: "2026-12-20",
    });

    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "sprint.created" }),
    );
  });

  it("rejects a sprint whose end date precedes the start date", async () => {
    const { service } = setup();

    await expect(
      service.create(context(), projectId, {
        name: "Sprint 1",
        startDate: "2026-12-20",
        endDate: "2026-12-14",
      }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_SPRINT_DATES" });
  });

  it("starts a planned sprint and publishes sprint.started", async () => {
    const { service, repository, events } = setup();

    const started = await service.start(context(), sprintId, {
      startDate: "2026-12-14",
      endDate: "2026-12-20",
    });

    expect(repository.start).toHaveBeenCalled();
    expect(started.status).toBe("active");
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "sprint.started" }),
    );
  });

  it("rejects start when another sprint is active", async () => {
    const { service } = setup(
      createRepository({ findActive: vi.fn(async () => sprint({ id: "other" })) }),
    );

    await expect(service.start(context(), sprintId, {})).rejects.toMatchObject({
      status: 409,
      code: "SPRINT_ALREADY_ACTIVE",
    });
  });

  it("rejects start from a completed sprint", async () => {
    const { service } = setup(
      createRepository({ findById: vi.fn(async () => sprint({ status: "completed" })) }),
    );

    await expect(service.start(context(), sprintId, {})).rejects.toMatchObject({
      status: 409,
      code: "INVALID_SPRINT_TRANSITION",
    });
  });

  it("completes an active sprint and publishes carry-over counts", async () => {
    const { service, repository, events } = setup(
      createRepository({ findById: vi.fn(async () => sprint({ status: "active" })) }),
    );

    await service.complete(context(), sprintId, { carryOver: "backlog" });

    expect(repository.complete).toHaveBeenCalledWith(
      tenant,
      sprintId,
      expect.objectContaining({ carryOver: "backlog", now }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "sprint.completed",
        payload: expect.objectContaining({ carriedOver: 2, carryOver: "backlog" }),
      }),
    );
  });

  it("rejects a carry-over target in another project", async () => {
    const targetId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
    const { service } = setup(
      createRepository({
        findById: vi.fn(async (_tenant, id) =>
          id === sprintId
            ? sprint({ status: "active" })
            : sprint({ id: targetId, projectId: "other" }),
        ),
      }),
    );

    await expect(
      service.complete(context(), sprintId, {
        carryOver: "sprint",
        carryOverSprintId: targetId,
      }),
    ).rejects.toMatchObject({ status: 400, code: "CARRY_OVER_TARGET_MISMATCH" });
  });

  it("rejects changes to a completed sprint", async () => {
    const { service } = setup(
      createRepository({ findById: vi.fn(async () => sprint({ status: "completed" })) }),
    );

    await expect(service.update(context(), sprintId, { name: "Nope" })).rejects.toMatchObject({
      status: 409,
      code: "SPRINT_COMPLETED",
    });
  });

  it("only deletes planned sprints", async () => {
    const { service } = setup(
      createRepository({ findById: vi.fn(async () => sprint({ status: "active" })) }),
    );

    await expect(service.remove(context(), sprintId)).rejects.toMatchObject({
      status: 409,
      code: "SPRINT_NOT_DELETABLE",
    });
  });

  it("rejects viewers from creating sprints", async () => {
    const { service } = setup(createRepository(), createAuthorizer(false));

    await expect(
      service.create(context("viewer"), projectId, { name: "Sprint" }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
