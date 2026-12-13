import { AppError } from "../../lib/app-error.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { SetAssigneesRequest } from "../../lib/contracts/card-details.js";
import type {
  CreateCardRequest,
  MoveCardRequest,
  UpdateCardRequest,
} from "../../lib/contracts/cards.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CardDetailRecord,
  CardListRecord,
  CardMoveBounds,
  CardRecord,
  CardServiceRepository,
  CardWithListRecord,
  CreateCardRecordInput,
  UpdateCardRecordInput,
} from "./card.repository.js";

export interface CardServiceDeps {
  repository: CardServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface CardService {
  list(context: AuthContext, listId: string): Promise<CardRecord[]>;
  detail(context: AuthContext, cardId: string): Promise<CardDetailRecord>;
  create(context: AuthContext, listId: string, input: CreateCardRequest): Promise<CardRecord>;
  update(context: AuthContext, cardId: string, input: UpdateCardRequest): Promise<CardRecord>;
  move(context: AuthContext, cardId: string, input: MoveCardRequest): Promise<CardRecord>;
  remove(context: AuthContext, cardId: string): Promise<void>;
  setAssignees(
    context: AuthContext,
    cardId: string,
    input: SetAssigneesRequest,
  ): Promise<CardDetailRecord>;
  addAssignee(context: AuthContext, cardId: string, userId: string): Promise<CardDetailRecord>;
  removeAssignee(context: AuthContext, cardId: string, userId: string): Promise<CardDetailRecord>;
}

function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value?.trim() ?? "";

  return trimmed.length > 0 ? trimmed : null;
}

function parseDueDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }

  return new Date(value);
}

function boundsFrom(input: MoveCardRequest): CardMoveBounds {
  return {
    beforeId: input.beforeId ?? null,
    afterId: input.afterId ?? null,
  };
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
          : "The position anchor was not found in the target list.";

    throw new AppError(400, "Validation Error", "The card move bounds are invalid.", {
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
      "The card could not be placed because no fractional position is available.",
      { code: "POSITION_CONFLICT" },
    );
  }

  throw error;
}

export function createCardService(deps: CardServiceDeps): CardService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadList(context: AuthContext, listId: string): Promise<CardListRecord> {
    return requireTenantResource(await deps.repository.findList(context.tenant, listId));
  }

  function requireActiveList(list: CardListRecord): CardListRecord {
    if (list.archivedAt !== null) {
      requireTenantResource(null);
    }

    return list;
  }

  async function loadCard(context: AuthContext, cardId: string): Promise<CardWithListRecord> {
    return requireTenantResource(await deps.repository.findById(context.tenant, cardId));
  }

  async function loadActiveCard(context: AuthContext, cardId: string): Promise<CardDetailRecord> {
    const card = requireTenantResource(await deps.repository.findDetail(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function requireAssignableMember(
    context: AuthContext,
    userId: string,
    path: string,
  ): Promise<void> {
    if ((await deps.repository.findActiveMember(context.tenant, userId)) === null) {
      throw new AppError(400, "Validation Error", "The assignee is not an active member.", {
        code: "ASSIGNEE_NOT_MEMBER",
        errors: [{ path, message: "Choose an active member of this organization." }],
      });
    }
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    card: CardRecord,
    projectId: string,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? card.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: card.id,
        version: version.toISOString(),
        boardId: card.boardId,
        projectId,
        ...extra,
      },
      dedupeKey: `${name}:${card.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  return {
    async list(context, listId) {
      const list = requireActiveList(await loadList(context, listId));

      await deps.authorizer.authorize(context, list.projectId, "content:read");

      return deps.repository.list(context.tenant, listId);
    },

    async detail(context, cardId) {
      const card = await loadActiveCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:read");

      return card;
    },

    async create(context, listId, input) {
      const list = requireActiveList(await loadList(context, listId));

      await deps.authorizer.authorize(context, list.projectId, "content:create");

      const record: CreateCardRecordInput = {
        title: input.title,
        description: normalizeOptionalText(input.description) ?? null,
        type: input.type ?? "task",
        dueDate: parseDueDate(input.dueDate) ?? null,
      };
      const card = await deps.repository.create(context.tenant, list, context.userId, record);

      publishEvent(
        "card.created",
        context,
        card,
        list.projectId,
        { listId: card.listId },
        card.createdAt,
      );

      return card;
    },

    async update(context, cardId, input) {
      const current = await loadCard(context, cardId);

      if (current.listArchivedAt !== null) {
        requireTenantResource(null);
      }

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const record: UpdateCardRecordInput = {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: normalizeOptionalText(input.description) ?? null }
          : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.dueDate !== undefined ? { dueDate: parseDueDate(input.dueDate) ?? null } : {}),
      };
      const card = requireTenantResource(
        await deps.repository.update(context.tenant, cardId, record),
      );

      publishEvent("card.updated", context, card, current.projectId, {
        listId: card.listId,
        fields: Object.keys(record),
      });

      return card;
    },

    async move(context, cardId, input) {
      const current = await loadCard(context, cardId);

      if (current.listArchivedAt !== null) {
        requireTenantResource(null);
      }

      if (current.parentCardId !== null) {
        throw new AppError(400, "Validation Error", "A subtask cannot be moved on the board.", {
          code: "SUBTASK_NOT_MOVEABLE",
        });
      }

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const targetList = requireTenantResource(
        await deps.repository.findList(context.tenant, input.listId),
      );

      if (targetList.boardId !== current.boardId) {
        throw new AppError(400, "Validation Error", "The target list is on another board.", {
          code: "TARGET_LIST_MISMATCH",
          errors: [{ path: "listId", message: "The target list must belong to the same board." }],
        });
      }

      if (targetList.archivedAt !== null) {
        throw new AppError(400, "Validation Error", "The target list is archived.", {
          code: "TARGET_LIST_ARCHIVED",
          errors: [{ path: "listId", message: "Choose an active list." }],
        });
      }

      let card: CardRecord;

      try {
        card = requireTenantResource(
          await deps.repository.move(context.tenant, cardId, input.listId, boundsFrom(input)),
        );
      } catch (error) {
        mapMoveError(error);
      }

      publishEvent("card.moved", context, card, current.projectId, {
        fromListId: current.listId,
        listId: card.listId,
        beforeId: input.beforeId ?? null,
        afterId: input.afterId ?? null,
      });

      return card;
    },

    async remove(context, cardId) {
      const current = await loadCard(context, cardId);

      if (current.listArchivedAt !== null) {
        requireTenantResource(null);
      }

      await deps.authorizer.authorize(context, current.projectId, "content:delete");

      const deletedAt = now();
      const deleted = await deps.repository.softDelete(context.tenant, cardId, deletedAt);

      if (!deleted) {
        requireTenantResource(null);
      }

      publishEvent("card.deleted", context, current, current.projectId, {}, deletedAt);
    },

    async setAssignees(context, cardId, input) {
      const current = await loadActiveCard(context, cardId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      for (const userId of input.userIds) {
        await requireAssignableMember(context, userId, "userIds");
      }

      const card = requireTenantResource(
        await deps.repository.setAssignees(context.tenant, cardId, input.userIds),
      );
      const before = new Set(current.assignees.map((assignee) => assignee.userId));
      const after = new Set(card.assignees.map((assignee) => assignee.userId));

      for (const assignee of card.assignees) {
        if (before.has(assignee.userId)) {
          continue;
        }

        publishEvent(
          "card.assignee_added",
          context,
          card,
          current.projectId,
          { userId: assignee.userId },
          card.updatedAt,
        );
      }

      for (const userId of before) {
        if (after.has(userId)) {
          continue;
        }

        publishEvent(
          "card.assignee_removed",
          context,
          card,
          current.projectId,
          { userId },
          card.updatedAt,
        );
      }

      return card;
    },

    async addAssignee(context, cardId, userId) {
      const current = await loadActiveCard(context, cardId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");
      await requireAssignableMember(context, userId, "userId");

      const card = requireTenantResource(
        await deps.repository.addAssignee(context.tenant, cardId, userId),
      );

      if (!current.assignees.some((assignee) => assignee.userId === userId)) {
        publishEvent(
          "card.assignee_added",
          context,
          card,
          current.projectId,
          { userId },
          card.updatedAt,
        );
      }

      return card;
    },

    async removeAssignee(context, cardId, userId) {
      const current = await loadActiveCard(context, cardId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const card = requireTenantResource(
        await deps.repository.removeAssignee(context.tenant, cardId, userId),
      );

      if (current.assignees.some((assignee) => assignee.userId === userId)) {
        publishEvent(
          "card.assignee_removed",
          context,
          card,
          current.projectId,
          { userId },
          card.updatedAt,
        );
      }

      return card;
    },
  };
}
