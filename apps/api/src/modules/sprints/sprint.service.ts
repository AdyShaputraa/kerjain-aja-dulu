import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CompleteSprintRequest,
  CreateSprintRequest,
  StartSprintRequest,
  UpdateSprintRequest,
} from "../../lib/contracts/sprints.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  SprintBoardRecord,
  SprintProjectRecord,
  SprintRecord,
  SprintServiceRepository,
} from "./sprint.repository.js";

export interface SprintServiceDeps {
  repository: SprintServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface SprintService {
  list(context: AuthContext, projectId: string): Promise<SprintRecord[]>;
  create(
    context: AuthContext,
    projectId: string,
    input: CreateSprintRequest,
  ): Promise<SprintRecord>;
  update(context: AuthContext, sprintId: string, input: UpdateSprintRequest): Promise<SprintRecord>;
  remove(context: AuthContext, sprintId: string): Promise<void>;
  start(context: AuthContext, sprintId: string, input: StartSprintRequest): Promise<SprintRecord>;
  complete(
    context: AuthContext,
    sprintId: string,
    input: CompleteSprintRequest,
  ): Promise<SprintRecord>;
  board(context: AuthContext, sprintId: string): Promise<SprintBoardRecord>;
}

function parseDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }

  return new Date(value);
}

function invalidDateRange(): AppError {
  return new AppError(400, "Validation Error", "The sprint dates are invalid.", {
    code: "INVALID_SPRINT_DATES",
    errors: [{ path: "endDate", message: "End date must be on or after the start date." }],
  });
}

function assertDateRange(
  startDate: Date | null | undefined,
  endDate: Date | null | undefined,
): void {
  if (startDate === undefined || startDate === null) {
    return;
  }

  if (endDate === undefined || endDate === null) {
    return;
  }

  if (endDate.getTime() < startDate.getTime()) {
    throw invalidDateRange();
  }
}

function invalidTransition(message: string, code: string, status = 409): AppError {
  return new AppError(status, status === 409 ? "Conflict" : "Validation Error", message, {
    code,
  });
}

export function createSprintService(deps: SprintServiceDeps): SprintService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadProject(
    context: AuthContext,
    projectId: string,
  ): Promise<SprintProjectRecord> {
    return requireTenantResource(await deps.repository.findProject(context.tenant, projectId));
  }

  async function loadSprint(context: AuthContext, sprintId: string): Promise<SprintRecord> {
    return requireTenantResource(await deps.repository.findById(context.tenant, sprintId));
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    sprint: SprintRecord,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? sprint.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: sprint.id,
        version: version.toISOString(),
        projectId: sprint.projectId,
        sprintId: sprint.id,
        name: sprint.name,
        status: sprint.status,
        ...extra,
      },
      dedupeKey: `${name}:${sprint.id}:${version.toISOString()}`,
    });
  }

  return {
    async list(context, projectId) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "content:read");

      return deps.repository.list(context.tenant, projectId);
    },

    async create(context, projectId, input) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "content:create");

      if (project.archivedAt !== null) {
        throw invalidTransition("The project is archived.", "PROJECT_ARCHIVED");
      }

      const startDate = parseDate(input.startDate) ?? null;
      const endDate = parseDate(input.endDate) ?? null;

      assertDateRange(startDate, endDate);

      const sprint = await deps.repository.create(context.tenant, projectId, context.userId, {
        name: input.name,
        goal: input.goal ?? null,
        startDate,
        endDate,
      });

      publishEvent("sprint.created", context, sprint, {}, sprint.createdAt);

      return sprint;
    },

    async update(context, sprintId, input) {
      const sprint = await loadSprint(context, sprintId);

      await deps.authorizer.authorize(context, sprint.projectId, "content:update");

      if (sprint.status === "completed") {
        throw invalidTransition("A completed sprint cannot be changed.", "SPRINT_COMPLETED");
      }

      const startDate =
        input.startDate === undefined ? sprint.startDate : (parseDate(input.startDate) ?? null);
      const endDate =
        input.endDate === undefined ? sprint.endDate : (parseDate(input.endDate) ?? null);

      assertDateRange(startDate, endDate);

      const updated = requireTenantResource(
        await deps.repository.update(context.tenant, sprintId, {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.goal !== undefined ? { goal: input.goal } : {}),
          ...(input.startDate !== undefined ? { startDate: startDate } : {}),
          ...(input.endDate !== undefined ? { endDate: endDate } : {}),
        }),
      );

      publishEvent("sprint.updated", context, updated);

      return updated;
    },

    async remove(context, sprintId) {
      const sprint = await loadSprint(context, sprintId);

      await deps.authorizer.authorize(context, sprint.projectId, "content:delete");

      if (sprint.status !== "planned") {
        throw invalidTransition("Only a planned sprint can be deleted.", "SPRINT_NOT_DELETABLE");
      }

      const deleted = await deps.repository.deletePlanned(context.tenant, sprintId);

      if (!deleted) {
        throw invalidTransition(
          "The sprint changed while it was being deleted.",
          "SPRINT_NOT_DELETABLE",
        );
      }

      publishEvent("sprint.deleted", context, sprint, {}, now());
    },

    async start(context, sprintId, input) {
      const sprint = await loadSprint(context, sprintId);

      await deps.authorizer.authorize(context, sprint.projectId, "content:update");

      if (sprint.status !== "planned") {
        throw invalidTransition(
          "Only a planned sprint can be started.",
          "INVALID_SPRINT_TRANSITION",
        );
      }

      const active = await deps.repository.findActive(context.tenant, sprint.projectId);

      if (active !== null) {
        throw invalidTransition(
          "Another sprint is already active in this project.",
          "SPRINT_ALREADY_ACTIVE",
        );
      }

      const startDate =
        input.startDate === undefined ? sprint.startDate : (parseDate(input.startDate) ?? null);
      const endDate =
        input.endDate === undefined ? sprint.endDate : (parseDate(input.endDate) ?? null);

      assertDateRange(startDate, endDate);

      const started = await deps.repository.start(
        context.tenant,
        sprintId,
        {
          startDate: startDate ?? now(),
          endDate: endDate ?? null,
        },
        now(),
      );

      if (started === null) {
        throw invalidTransition(
          "Another sprint became active while this sprint was starting.",
          "SPRINT_ALREADY_ACTIVE",
        );
      }

      publishEvent("sprint.started", context, started, {
        startDate: started.startDate?.toISOString() ?? null,
        endDate: started.endDate?.toISOString() ?? null,
      });

      return started;
    },

    async complete(context, sprintId, input) {
      const sprint = await loadSprint(context, sprintId);

      await deps.authorizer.authorize(context, sprint.projectId, "content:update");

      if (sprint.status !== "active") {
        throw invalidTransition(
          "Only an active sprint can be completed.",
          "INVALID_SPRINT_TRANSITION",
        );
      }

      let targetSprintId: string | undefined;

      if (input.carryOver === "sprint") {
        targetSprintId = input.carryOverSprintId;
        const target = requireTenantResource(
          await deps.repository.findById(context.tenant, targetSprintId ?? ""),
        );

        if (target.projectId !== sprint.projectId) {
          throw new AppError(400, "Validation Error", "The target sprint is in another project.", {
            code: "CARRY_OVER_TARGET_MISMATCH",
            errors: [
              {
                path: "carryOverSprintId",
                message: "The target sprint must belong to the same project.",
              },
            ],
          });
        }

        if (target.status === "completed" || target.id === sprint.id) {
          throw new AppError(400, "Validation Error", "The target sprint cannot receive cards.", {
            code: "INVALID_CARRY_OVER_TARGET",
            errors: [
              {
                path: "carryOverSprintId",
                message: "Choose an open sprint in the same project.",
              },
            ],
          });
        }
      }

      const result = await deps.repository.complete(context.tenant, sprintId, {
        carryOver: input.carryOver,
        ...(targetSprintId !== undefined ? { targetSprintId } : {}),
        now: now(),
      });

      if (result === null) {
        throw invalidTransition(
          "The sprint or carry-over target changed while completing.",
          "INVALID_SPRINT_TRANSITION",
        );
      }

      publishEvent("sprint.completed", context, result.sprint, {
        carriedOver: result.carriedOver,
        carryOver: input.carryOver,
        targetSprintId: result.targetSprintId,
        endDate: result.sprint.endDate?.toISOString() ?? null,
      });

      return result.sprint;
    },

    async board(context, sprintId) {
      const sprint = await loadSprint(context, sprintId);

      await deps.authorizer.authorize(context, sprint.projectId, "content:read");

      return requireTenantResource(await deps.repository.board(context.tenant, sprintId));
    },
  };
}
