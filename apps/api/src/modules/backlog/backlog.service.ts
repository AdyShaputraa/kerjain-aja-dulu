import { AppError } from "../../lib/app-error.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { MoveBacklogCardRequest } from "../../lib/contracts/backlog.js";
import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  BacklogCardContext,
  BacklogCardRecord,
  BacklogServiceRepository,
} from "./backlog.repository.js";

export interface BacklogServiceDeps {
  repository: BacklogServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
}

export interface BacklogService {
  list(context: AuthContext, projectId: string): Promise<BacklogCardRecord[]>;
  assignToSprint(
    context: AuthContext,
    cardId: string,
    sprintId: string,
  ): Promise<BacklogCardRecord | BacklogCardContext>;
  moveToBacklog(
    context: AuthContext,
    cardId: string,
  ): Promise<BacklogCardRecord | BacklogCardContext>;
  reorder(
    context: AuthContext,
    cardId: string,
    input: MoveBacklogCardRequest,
  ): Promise<BacklogCardRecord | BacklogCardContext>;
}

function mapMoveError(error: unknown): never {
  if (error instanceof InvalidMoveBoundsError) {
    const field =
      error.reason === "anchor_not_found" || error.reason === "anchor_in_other_collection"
        ? "beforeId"
        : "afterId";
    const message =
      error.reason === "inverted_bounds"
        ? "The position bounds are inverted or identical."
        : error.reason === "self_reference"
          ? "A card cannot be positioned relative to itself."
          : "The position anchor was not found in the target backlog.";

    throw new AppError(400, "Validation Error", "The backlog move bounds are invalid.", {
      code: "INVALID_MOVE_BOUNDS",
      errors: [{ path: field, message }],
    });
  }

  if (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "PositionExhaustedError"
  ) {
    throw new AppError(
      409,
      "Conflict",
      "The card could not be placed because no backlog position is available.",
      { code: "POSITION_CONFLICT" },
    );
  }

  throw error;
}

function subtaskError(): AppError {
  return new AppError(400, "Validation Error", "A subtask cannot be placed in the backlog.", {
    code: "SUBTASK_NOT_BACKLOG",
    errors: [{ path: "cardId", message: "Only top-level cards can be planned." }],
  });
}

export function createBacklogService(deps: BacklogServiceDeps): BacklogService {
  const events = deps.events;

  async function loadCard(context: AuthContext, cardId: string): Promise<BacklogCardContext> {
    return requireTenantResource(await deps.repository.findCardContext(context.tenant, cardId));
  }

  function publishSprintChanged(
    context: AuthContext,
    card: BacklogCardContext | BacklogCardRecord,
    input: { fromSprintId: string | null; sprintId: string | null; sprintName: string | null },
  ): void {
    events?.publish({
      name: "card.sprint_changed",
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: card.updatedAt,
      payload: {
        entityId: card.id,
        version: card.updatedAt.toISOString(),
        boardId: card.boardId,
        projectId: card.projectId,
        cardId: card.id,
        cardTitle: card.title,
        fromSprintId: input.fromSprintId,
        sprintId: input.sprintId,
        sprintName: input.sprintName,
      },
      dedupeKey: `card.sprint_changed:${card.id}:${card.updatedAt.toISOString()}:${input.sprintId ?? "backlog"}`,
    });
  }

  return {
    async list(context, projectId) {
      await deps.authorizer.authorize(context, projectId, "content:read");

      return deps.repository.list(context.tenant, projectId);
    },

    async assignToSprint(context, cardId, sprintId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:update");

      if (card.parentCardId !== null || card.isSubtask) {
        throw subtaskError();
      }

      const sprint = requireTenantResource(
        await deps.repository.findSprint(context.tenant, sprintId),
      );

      if (sprint.projectId !== card.projectId) {
        throw new AppError(400, "Validation Error", "The sprint belongs to another project.", {
          code: "SPRINT_PROJECT_MISMATCH",
          errors: [
            {
              path: "sprintId",
              message: "Choose a sprint in the same project as the card.",
            },
          ],
        });
      }

      if (sprint.status === "completed") {
        throw new AppError(409, "Conflict", "A completed sprint cannot receive cards.", {
          code: "SPRINT_CLOSED",
        });
      }

      if (card.sprintId === sprint.id) {
        return card;
      }

      const updated = requireTenantResource(
        await deps.repository.assignToSprint(context.tenant, card, sprint),
      );

      publishSprintChanged(context, updated, {
        fromSprintId: card.sprintId,
        sprintId: sprint.id,
        sprintName: sprint.name,
      });

      return updated;
    },

    async moveToBacklog(context, cardId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:update");

      if (card.parentCardId !== null || card.isSubtask) {
        throw subtaskError();
      }

      if (card.sprintId === null && card.backlogRank !== null) {
        return card;
      }

      const updated = await deps.repository.moveToBacklog(context.tenant, card);

      publishSprintChanged(context, updated, {
        fromSprintId: card.sprintId,
        sprintId: null,
        sprintName: null,
      });

      return updated;
    },

    async reorder(context, cardId, input) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:update");

      if (card.parentCardId !== null || card.isSubtask) {
        throw subtaskError();
      }

      if (card.sprintId !== null) {
        throw new AppError(400, "Validation Error", "Only backlog cards can be reordered.", {
          code: "CARD_NOT_IN_BACKLOG",
          errors: [
            {
              path: "cardId",
              message: "Move the card to the backlog before reordering it.",
            },
          ],
        });
      }

      let updated: BacklogCardContext;

      try {
        updated = await deps.repository.reorder(context.tenant, card, {
          beforeId: input.beforeId ?? null,
          afterId: input.afterId ?? null,
        });
      } catch (error) {
        mapMoveError(error);
      }

      events?.publish({
        name: "card.backlog_reordered",
        organizationId: context.tenant.organizationId,
        actorId: context.userId,
        occurredAt: updated.updatedAt,
        payload: {
          entityId: updated.id,
          version: updated.updatedAt.toISOString(),
          boardId: updated.boardId,
          projectId: updated.projectId,
          cardId: updated.id,
          cardTitle: updated.title,
          backlogRank: updated.backlogRank,
          beforeId: input.beforeId ?? null,
          afterId: input.afterId ?? null,
        },
        dedupeKey: `card.backlog_reordered:${updated.id}:${updated.updatedAt.toISOString()}`,
      });

      return updated;
    },
  };
}
