import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { CreateSubtaskRequest, UpdateSubtaskRequest } from "../../lib/contracts/subtasks.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  SubtaskParentRecord,
  SubtaskRecord,
  SubtaskServiceRepository,
  SubtaskWithParentRecord,
} from "./subtask.repository.js";

export interface SubtaskServiceDeps {
  repository: SubtaskServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface SubtaskService {
  list(context: AuthContext, cardId: string): Promise<SubtaskRecord[]>;
  create(context: AuthContext, cardId: string, input: CreateSubtaskRequest): Promise<SubtaskRecord>;
  update(
    context: AuthContext,
    subtaskId: string,
    input: UpdateSubtaskRequest,
  ): Promise<SubtaskRecord>;
  remove(context: AuthContext, subtaskId: string): Promise<void>;
}

export function createSubtaskService(deps: SubtaskServiceDeps): SubtaskService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadCard(context: AuthContext, cardId: string): Promise<SubtaskParentRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function loadSubtask(
    context: AuthContext,
    subtaskId: string,
  ): Promise<SubtaskWithParentRecord> {
    const subtask = requireTenantResource(
      await deps.repository.findSubtask(context.tenant, subtaskId),
    );

    if (subtask.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return subtask;
  }

  async function requireAssignableMember(context: AuthContext, userId: string): Promise<void> {
    if ((await deps.repository.findActiveMember(context.tenant, userId)) === null) {
      throw new AppError(400, "Validation Error", "The assignee is not an active member.", {
        code: "ASSIGNEE_NOT_MEMBER",
        errors: [{ path: "assigneeId", message: "Choose an active member of this organization." }],
      });
    }
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    subtask: { id: string },
    projectId: string,
    boardId: string,
    parentCardId: string,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? now();

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: subtask.id,
        version: version.toISOString(),
        boardId,
        projectId,
        parentCardId,
        ...extra,
      },
      dedupeKey: `${name}:${subtask.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  return {
    async list(context, cardId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:read");

      if (card.isSubtask || card.parentCardId !== null) {
        return [];
      }

      return deps.repository.list(context.tenant, cardId);
    },

    async create(context, cardId, input) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:create");

      if (card.isSubtask || card.parentCardId !== null) {
        throw new AppError(400, "Validation Error", "Subtasks cannot have their own subtasks.", {
          code: "SUBTASK_DEPTH_EXCEEDED",
        });
      }

      if (input.assigneeId !== undefined && input.assigneeId !== null) {
        await requireAssignableMember(context, input.assigneeId);
      }

      const subtask = await deps.repository.create(
        context.tenant,
        card,
        input.title,
        input.assigneeId ?? null,
      );

      publishEvent("card.subtask_created", context, subtask, card.projectId, card.boardId, card.id);

      return subtask;
    },

    async update(context, subtaskId, input) {
      const current = await loadSubtask(context, subtaskId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      if (input.assigneeId !== undefined && input.assigneeId !== null) {
        await requireAssignableMember(context, input.assigneeId);
      }

      const subtask = requireTenantResource(
        await deps.repository.update(context.tenant, subtaskId, {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.completed !== undefined ? { completedAt: input.completed ? now() : null } : {}),
          ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
        }),
      );

      if (input.completed === true && current.completedAt === null) {
        publishEvent(
          "card.subtask_completed",
          context,
          subtask,
          current.projectId,
          current.boardId,
          current.parentCardId ?? "",
          {},
          subtask.updatedAt,
        );
      } else {
        publishEvent(
          "card.subtask_updated",
          context,
          subtask,
          current.projectId,
          current.boardId,
          current.parentCardId ?? "",
          {},
          subtask.updatedAt,
        );
      }

      return subtask;
    },

    async remove(context, subtaskId) {
      const current = await loadSubtask(context, subtaskId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const deletedAt = now();
      const removed = await deps.repository.remove(context.tenant, subtaskId, deletedAt);

      if (!removed) {
        requireTenantResource(null);
      }

      publishEvent(
        "card.subtask_deleted",
        context,
        current,
        current.projectId,
        current.boardId,
        current.parentCardId ?? "",
        {},
        deletedAt,
      );
    },
  };
}
