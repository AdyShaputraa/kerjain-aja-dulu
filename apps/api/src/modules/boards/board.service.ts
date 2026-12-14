import { AppError } from "../../lib/app-error.js";
import { CUSTOM_FIELD_NUMBER_MAX } from "../../lib/contracts/custom-fields.js";
import { addLocalDays, startOfLocalDay } from "../../lib/timezone.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { JsonCache } from "../../lib/cache.js";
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
  BoardCustomFieldFilter,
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
  cache?: JsonCache;
  cacheTtlSeconds?: number;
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

function isoDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

function rehydrateSnapshotContent(value: unknown): BoardSnapshotContent | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const record = value as {
    lists?: unknown;
    cards?: unknown;
    version?: unknown;
  };

  if (!Array.isArray(record.lists) || !Array.isArray(record.cards) || !record.version) {
    return null;
  }

  const lists = record.lists as SnapshotListRecord[];
  const cards = record.cards as SnapshotCardRecord[];

  return {
    lists: lists.map((list) => ({
      ...list,
      createdAt: isoDate(list.createdAt),
      updatedAt: isoDate(list.updatedAt),
    })),
    cards: cards.map((card) => ({
      ...card,
      dueDate: card.dueDate === null || card.dueDate === undefined ? null : isoDate(card.dueDate),
      createdAt: isoDate(card.createdAt),
      updatedAt: isoDate(card.updatedAt),
    })),
    version: isoDate(record.version),
  };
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

  function invalidCustomFieldFilter(message: string): AppError {
    return new AppError(400, "Validation Error", message, {
      code: "FILTER_CUSTOM_FIELD_INVALID",
      errors: [{ path: "cf", message }],
    });
  }

  function parseCustomFieldFilter(
    field: { id: string; type: string; options: string[] },
    raw: string,
  ): BoardCustomFieldFilter | null {
    const value = raw.trim();

    if (value.length === 0) {
      return null;
    }

    if (field.type === "number") {
      const parsed = Number(value);

      if (!Number.isFinite(parsed) || Math.abs(parsed) > CUSTOM_FIELD_NUMBER_MAX) {
        throw invalidCustomFieldFilter("The custom field number filter is invalid.");
      }

      return { fieldId: field.id, type: "number", value: parsed };
    }

    if (field.type === "date") {
      const parsed = new Date(`${value}T00:00:00.000Z`);

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== value
      ) {
        throw invalidCustomFieldFilter("The custom field date filter must use YYYY-MM-DD.");
      }

      return { fieldId: field.id, type: "date", value };
    }

    if (field.type === "select") {
      if (!field.options.includes(value)) {
        throw invalidCustomFieldFilter("The custom field select filter is not a valid option.");
      }

      return { fieldId: field.id, type: "select", value };
    }

    return { fieldId: field.id, type: "text", value };
  }

  async function resolveCustomFieldFilters(
    context: AuthContext,
    projectId: string,
    input: Record<string, string> | undefined,
  ): Promise<BoardCustomFieldFilter[]> {
    if (input === undefined) {
      return [];
    }

    const entries = Object.entries(input);

    if (entries.length === 0) {
      return [];
    }

    const fields = await deps.repository.findProjectCustomFields(context.tenant, projectId);
    const byKey = new Map(fields.map((field) => [field.key, field]));
    const filters: BoardCustomFieldFilter[] = [];

    for (const [key, raw] of entries) {
      const field = byKey.get(key);

      // A saved board URL may reference a field that was deleted. Ignoring the
      // stale key keeps the board usable instead of failing every request.
      if (field === undefined) {
        continue;
      }

      const filter = parseCustomFieldFilter(field, raw);

      if (filter !== null) {
        filters.push(filter);
      }
    }

    return filters;
  }

  async function resolveSnapshotFilters(
    context: AuthContext,
    boardId: string,
    projectId: string,
    query: BoardSnapshotQuery | undefined,
  ): Promise<SnapshotCardFilters> {
    if (query === undefined) {
      return { assigneeIds: [], labelIds: [], customFields: [] };
    }

    const assigneeIds = [...new Set(query.assignee ?? [])];
    const labelIds = [...new Set(query.label ?? [])];
    const customFields = await resolveCustomFieldFilters(context, projectId, query.cf);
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
      return { assigneeIds, labelIds, customFields };
    }

    if (query.due === "none") {
      return { assigneeIds, labelIds, customFields, due: { none: true } };
    }

    const timezone = await deps.repository.findOrganizationTimezone(context.tenant);
    const start = startOfLocalDay(now(), timezone);

    if (query.due === "overdue") {
      return { assigneeIds, labelIds, customFields, due: { from: new Date(0), to: start } };
    }

    return {
      assigneeIds,
      labelIds,
      customFields,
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

      const filters = await resolveSnapshotFilters(context, boardId, board.projectId, query);
      const filterKey = [
        [...filters.assigneeIds].sort().join(","),
        [...filters.labelIds].sort().join(","),
        filters.due === undefined ? "" : "none" in filters.due ? "none" : "window",
        filters.customFields
          .map((filter) => `${filter.fieldId}:${String(filter.value)}`)
          .sort()
          .join(","),
      ].join("|");
      const cacheTtlSeconds = deps.cacheTtlSeconds ?? 0;
      const cacheKey = `board:snapshot:${context.organizationId}:${boardId}:${filterKey}`;
      let content =
        deps.cache && cacheTtlSeconds > 0
          ? rehydrateSnapshotContent(await deps.cache.get<unknown>(cacheKey))
          : null;

      if (!content) {
        content = await deps.repository.snapshotContent(context.tenant, boardId, filters);

        if (deps.cache && cacheTtlSeconds > 0) {
          await deps.cache.set(cacheKey, content, cacheTtlSeconds);
        }
      }

      const version = snapshotVersion(board, content);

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
