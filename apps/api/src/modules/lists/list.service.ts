import { AppError } from "../../lib/app-error.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CreateListRequest,
  MoveListRequest,
  UpdateListRequest,
} from "../../lib/contracts/lists.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CreateListRecordInput,
  ListMoveBounds,
  ListRecord,
  ListServiceRepository,
  ListWithBoardRecord,
  UpdateListRecordInput,
} from "./list.repository.js";

export interface ListServiceDeps {
  repository: ListServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface ListService {
  list(context: AuthContext, boardId: string): Promise<ListRecord[]>;
  create(context: AuthContext, boardId: string, input: CreateListRequest): Promise<ListRecord>;
  update(context: AuthContext, listId: string, input: UpdateListRequest): Promise<ListRecord>;
  move(context: AuthContext, listId: string, input: MoveListRequest): Promise<ListRecord>;
  archive(context: AuthContext, listId: string): Promise<void>;
}

function boundsFrom(input: MoveListRequest): ListMoveBounds {
  return {
    beforeId: input.beforeId ?? null,
    afterId: input.afterId ?? null,
  };
}

function validationError(reason: InvalidMoveBoundsError["reason"]): AppError {
  const field =
    reason === "anchor_not_found" || reason === "anchor_in_other_collection"
      ? "beforeId"
      : "afterId";
  const message =
    reason === "inverted_bounds"
      ? "The position bounds are inverted or identical."
      : reason === "self_reference"
        ? "A list cannot be positioned relative to itself."
        : "The position anchor was not found on this board.";

  return new AppError(400, "Validation Error", "The list move bounds are invalid.", {
    code: "INVALID_MOVE_BOUNDS",
    errors: [{ path: field, message }],
  });
}

export function createListService(deps: ListServiceDeps): ListService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadList(context: AuthContext, listId: string): Promise<ListWithBoardRecord> {
    return requireTenantResource(await deps.repository.findById(context.tenant, listId));
  }

  function requireActiveList(list: ListWithBoardRecord): ListWithBoardRecord {
    if (list.archivedAt !== null) {
      requireTenantResource(null);
    }

    return list;
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    list: ListRecord,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? list.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: list.id,
        version: version.toISOString(),
        boardId: list.boardId,
        ...extra,
      },
      dedupeKey: `${name}:${list.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  function mapMoveError(error: unknown): never {
    if (error instanceof InvalidMoveBoundsError) {
      throw validationError(error.reason);
    }

    if (
      typeof error === "object" &&
      error !== null &&
      (error as { name?: unknown }).name === "PositionExhaustedError"
    ) {
      throw new AppError(
        409,
        "Conflict",
        "The list could not be placed because no fractional position is available.",
        { code: "POSITION_CONFLICT" },
      );
    }

    throw error;
  }

  return {
    async list(context, boardId) {
      const board = requireTenantResource(await deps.repository.findBoard(context.tenant, boardId));

      await deps.authorizer.authorize(context, board.projectId, "content:read");

      return deps.repository.list(context.tenant, boardId);
    },

    async create(context, boardId, input) {
      const board = requireTenantResource(await deps.repository.findBoard(context.tenant, boardId));

      await deps.authorizer.authorize(context, board.projectId, "content:create");

      const record: CreateListRecordInput = { name: input.name };
      const list = await deps.repository.create(context.tenant, boardId, record);

      publishEvent("list.created", context, list, { projectId: board.projectId }, list.createdAt);

      return list;
    },

    async update(context, listId, input) {
      const current = requireActiveList(await loadList(context, listId));

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const record: UpdateListRecordInput = { name: input.name };
      const list = requireTenantResource(
        await deps.repository.update(context.tenant, listId, record),
      );

      publishEvent("list.updated", context, list, {
        projectId: current.projectId,
        fields: ["name"],
      });

      return list;
    },

    async move(context, listId, input) {
      const current = requireActiveList(await loadList(context, listId));

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      let list: ListRecord;

      try {
        list = requireTenantResource(
          await deps.repository.move(context.tenant, listId, current.boardId, boundsFrom(input)),
        );
      } catch (error) {
        mapMoveError(error);
      }

      publishEvent("list.moved", context, list, {
        projectId: current.projectId,
        beforeId: input.beforeId ?? null,
        afterId: input.afterId ?? null,
      });

      return list;
    },

    async archive(context, listId) {
      const current = await loadList(context, listId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      if (current.archivedAt !== null) {
        return;
      }

      const archived = await deps.repository.archive(context.tenant, listId, now());

      if (!archived) {
        requireTenantResource(null);
      }

      publishEvent("list.archived", context, current, { projectId: current.projectId });
    },
  };
}
