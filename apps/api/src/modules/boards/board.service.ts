import { AppError } from "../../lib/app-error.js";
import { addLocalDays, startOfLocalDay } from "../../lib/timezone.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  BoardSnapshotQuery,
  CreateBoardRequest,
  FavoriteBoardRequest,
  UpdateBoardRequest,
} from "../../lib/contracts/boards.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  BoardListFilters,
  BoardRecord,
  BoardServiceRepository,
  BoardSnapshotContent,
  BoardWithFavoriteRecord,
  CreateBoardRecordInput,
  SnapshotCardFilters,
  SnapshotCardRecord,
  SnapshotListRecord,
  UpdateBoardRecordInput,
} from "./board.repository.js";

function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value?.trim() ?? "";

  return trimmed.length > 0 ? trimmed : null;
}

export interface BoardServiceDeps {
  repository: BoardServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface BoardSnapshot {
  board: BoardWithFavoriteRecord;
  lists: SnapshotListRecord[];
  cards: SnapshotCardRecord[];
  version: string;
  etag: string;
}

function snapshotVersion(board: BoardRecord, content: BoardSnapshotContent): Date {
  return new Date(Math.max(board.updatedAt.getTime(), content.version.getTime()));
}

export interface BoardService {
  list(
    context: AuthContext,
    projectId: string,
    filters: BoardListFilters,
  ): Promise<BoardWithFavoriteRecord[]>;
  get(context: AuthContext, boardId: string): Promise<BoardWithFavoriteRecord>;
  snapshot(
    context: AuthContext,
    boardId: string,
    query?: BoardSnapshotQuery,
  ): Promise<BoardSnapshot>;
  create(
    context: AuthContext,
    projectId: string,
    input: CreateBoardRequest,
  ): Promise<BoardWithFavoriteRecord>;
  update(
    context: AuthContext,
    boardId: string,
    input: UpdateBoardRequest,
  ): Promise<BoardWithFavoriteRecord>;
  archive(
    context: AuthContext,
    boardId: string,
    archived: boolean,
  ): Promise<BoardWithFavoriteRecord>;
  favorite(
    context: AuthContext,
    boardId: string,
    input: FavoriteBoardRequest,
  ): Promise<BoardWithFavoriteRecord>;
  remove(context: AuthContext, boardId: string): Promise<void>;
}

export function createBoardService(deps: BoardServiceDeps): BoardService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function resolveSnapshotFilters(
    context: AuthContext,
    boardId: string,
    query: BoardSnapshotQuery | undefined,
  ): Promise<SnapshotCardFilters> {
    if (query === undefined) {
      return { assigneeIds: [], labelIds: [] };
    }

    const assigneeIds = [...new Set(query.assignee ?? [])];
    const labelIds = [...new Set(query.label ?? [])];
    const activeMembers = await deps.repository.findActiveMemberIds(context.tenant, assigneeIds);

    if (activeMembers.length !== assigneeIds.length) {
      throw new AppError(400, "Validation Error", "An assignee filter is invalid.", {
        code: "FILTER_ASSIGNEE_NOT_FOUND",
        errors: [
          { path: "assignee", message: "Every assignee must be an active organization member." },
        ],
      });
    }

    const boardLabels = await deps.repository.findBoardLabelIds(context.tenant, boardId, labelIds);

    if (boardLabels.length !== labelIds.length) {
      throw new AppError(400, "Validation Error", "A label filter is invalid.", {
        code: "FILTER_LABEL_NOT_FOUND",
        errors: [{ path: "label", message: "Every label must belong to this board." }],
      });
    }

    if (query.due === undefined) {
      return { assigneeIds, labelIds };
    }

    if (query.due === "none") {
      return { assigneeIds, labelIds, due: { none: true } };
    }

    const timezone = await deps.repository.findOrganizationTimezone(context.tenant);
    const start = startOfLocalDay(now(), timezone);

    if (query.due === "overdue") {
      return { assigneeIds, labelIds, due: { from: new Date(0), to: start } };
    }

    return {
      assigneeIds,
      labelIds,
      due: {
        from: start,
        to: addLocalDays(start, query.due === "today" ? 1 : 7, timezone),
      },
    };
  }

  async function loadBoard(
    context: AuthContext,
    boardId: string,
  ): Promise<BoardWithFavoriteRecord> {
    return requireTenantResource(
      await deps.repository.findById(context.tenant, boardId, context.userId),
    );
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    board: BoardRecord,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? board.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: board.id,
        version: version.toISOString(),
        projectId: board.projectId,
        ...extra,
      },
      dedupeKey: `${name}:${board.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  return {
    async list(context, projectId, filters) {
      const authorization = await deps.authorizer.authorize(context, projectId, "content:read");

      return deps.repository.list(context.tenant, authorization.projectId, context.userId, filters);
    },

    async get(context, boardId) {
      const board = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, board.projectId, "content:read");

      return board;
    },

    async snapshot(context, boardId, query) {
      const board = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, board.projectId, "content:read");

      const filters = await resolveSnapshotFilters(context, boardId, query);
      const content = await deps.repository.snapshotContent(context.tenant, boardId, filters);
      const version = snapshotVersion(board, content);
      const filterKey = [
        [...filters.assigneeIds].sort().join(","),
        [...filters.labelIds].sort().join(","),
        filters.due === undefined ? "" : "none" in filters.due ? "none" : "window",
      ].join("|");

      return {
        board,
        lists: content.lists,
        cards: content.cards,
        version: version.toISOString(),
        etag: `"${board.id}-${version.getTime()}-${content.lists.length}-${content.cards.length}-${filterKey}"`,
      };
    },

    async create(context, projectId, input) {
      const authorization = await deps.authorizer.authorize(context, projectId, "content:create");
      const record: CreateBoardRecordInput = {
        name: input.name,
        description: normalizeOptionalText(input.description) ?? null,
        backgroundPreset: input.backgroundPreset,
      };
      const board = await deps.repository.create(
        context.tenant,
        authorization.projectId,
        context.userId,
        record,
      );

      publishEvent(
        "board.created",
        context,
        board,
        { backgroundPreset: board.backgroundPreset },
        board.createdAt,
      );

      return { ...board, isFavorite: false };
    },

    async update(context, boardId, input) {
      const current = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const record: UpdateBoardRecordInput = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: normalizeOptionalText(input.description) ?? null }
          : {}),
        ...(input.backgroundPreset !== undefined
          ? { backgroundPreset: input.backgroundPreset }
          : {}),
      };

      const board = requireTenantResource(
        await deps.repository.update(context.tenant, boardId, context.userId, record),
      );

      publishEvent("board.updated", context, board, { fields: Object.keys(record) });

      return board;
    },

    async archive(context, boardId, archived) {
      const current = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      if (archived === (current.archivedAt !== null)) {
        return current;
      }

      const board = requireTenantResource(
        await deps.repository.setArchived(
          context.tenant,
          boardId,
          context.userId,
          archived ? now() : null,
        ),
      );

      publishEvent("board.archived", context, board, { archived });

      return board;
    },

    async favorite(context, boardId, input) {
      const current = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, current.projectId, "content:read");

      if (current.isFavorite === input.favorite) {
        return current;
      }

      await deps.repository.setFavorite(context.tenant, boardId, context.userId, input.favorite);

      const board = { ...current, isFavorite: input.favorite };

      publishEvent("board.favorited", context, board, { favorite: input.favorite }, now());

      return board;
    },

    async remove(context, boardId) {
      const current = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, current.projectId, "content:delete");

      const deleted = await deps.repository.softDelete(context.tenant, boardId);

      if (!deleted) {
        requireTenantResource(null);
      }

      publishEvent("board.deleted", context, current);
    },
  };
}
