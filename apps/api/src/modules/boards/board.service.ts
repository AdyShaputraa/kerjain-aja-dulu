import { createRbacPolicy, type RbacPolicy } from "../rbac/rbac.policy.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CreateBoardRequest,
  FavoriteBoardRequest,
  UpdateBoardRequest,
} from "../../lib/contracts/boards.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  BoardListFilters,
  BoardRecord,
  BoardServiceRepository,
  BoardWithFavoriteRecord,
  CreateBoardRecordInput,
  UpdateBoardRecordInput,
} from "./board.repository.js";
import type { Logger } from "pino";

function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value?.trim() ?? "";

  return trimmed.length > 0 ? trimmed : null;
}

export interface BoardServiceDeps {
  repository: BoardServiceRepository;
  policy?: RbacPolicy;
  logger?: Pick<Logger, "info">;
  now?: () => Date;
}

export interface BoardService {
  list(
    context: AuthContext,
    projectId: string,
    filters: BoardListFilters,
  ): Promise<BoardWithFavoriteRecord[]>;
  get(context: AuthContext, boardId: string): Promise<BoardWithFavoriteRecord>;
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
  const policy = deps.policy ?? createRbacPolicy();
  const logger = deps.logger;
  const now = deps.now ?? (() => new Date());

  async function loadProject(context: AuthContext, projectId: string): Promise<{ id: string }> {
    return requireTenantResource(await deps.repository.findProject(context.tenant, projectId));
  }

  async function loadBoard(
    context: AuthContext,
    boardId: string,
  ): Promise<BoardWithFavoriteRecord> {
    return requireTenantResource(
      await deps.repository.findById(context.tenant, boardId, context.userId),
    );
  }

  function logEvent(
    event: string,
    context: AuthContext,
    board: BoardRecord,
    extra: Record<string, unknown> = {},
  ): void {
    logger?.info(
      {
        event,
        organizationId: context.tenant.organizationId,
        projectId: board.projectId,
        boardId: board.id,
        actorId: context.userId,
        ...extra,
      },
      "Board event",
    );
  }

  return {
    async list(context, projectId, filters) {
      policy.authorize(context.role, "content:read");

      const project = await loadProject(context, projectId);

      return deps.repository.list(context.tenant, project.id, context.userId, filters);
    },

    async get(context, boardId) {
      policy.authorize(context.role, "content:read");

      return loadBoard(context, boardId);
    },

    async create(context, projectId, input) {
      policy.authorize(context.role, "content:create");

      const project = await loadProject(context, projectId);
      const record: CreateBoardRecordInput = {
        name: input.name,
        description: normalizeOptionalText(input.description) ?? null,
        backgroundPreset: input.backgroundPreset,
      };
      const board = await deps.repository.create(
        context.tenant,
        project.id,
        context.userId,
        record,
      );

      logEvent("board.created", context, board, { backgroundPreset: board.backgroundPreset });

      return { ...board, isFavorite: false };
    },

    async update(context, boardId, input) {
      policy.authorize(context.role, "content:update");

      await loadBoard(context, boardId);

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

      logEvent("board.updated", context, board, { fields: Object.keys(record) });

      return board;
    },

    async archive(context, boardId, archived) {
      policy.authorize(context.role, "content:update");

      const current = await loadBoard(context, boardId);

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

      logEvent("board.archived", context, board, { archived });

      return board;
    },

    async favorite(context, boardId, input) {
      policy.authorize(context.role, "content:read");

      const current = await loadBoard(context, boardId);

      if (current.isFavorite === input.favorite) {
        return current;
      }

      await deps.repository.setFavorite(context.tenant, boardId, context.userId, input.favorite);

      const board = { ...current, isFavorite: input.favorite };

      logEvent("board.favorited", context, board, { favorite: input.favorite });

      return board;
    },

    async remove(context, boardId) {
      policy.authorize(context.role, "content:delete");

      const current = await loadBoard(context, boardId);
      const deleted = await deps.repository.softDelete(context.tenant, boardId);

      if (!deleted) {
        requireTenantResource(null);
      }

      logEvent("board.deleted", context, current);
    },
  };
}
