import {
  archiveBoardRequestSchema,
  boardParamsSchema,
  createBoardRequestSchema,
  favoriteBoardRequestSchema,
  listBoardsQuerySchema,
  projectParamsSchema,
  updateBoardRequestSchema,
} from "../../lib/contracts/boards.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { BoardWithFavoriteRecord } from "./board.repository.js";
import type { BoardService } from "./board.service.js";
import type { Request, Response } from "express";

function publicBoard(board: BoardWithFavoriteRecord) {
  return {
    id: board.id,
    projectId: board.projectId,
    name: board.name,
    description: board.description,
    backgroundPreset: board.backgroundPreset,
    archivedAt: board.archivedAt?.toISOString() ?? null,
    isFavorite: board.isFavorite,
    createdById: board.createdById,
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
  };
}

export interface BoardController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  get(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  archive(context: AuthContext, request: Request, response: Response): Promise<void>;
  favorite(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createBoardController(service: BoardService): BoardController {
  return {
    async list(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const query = listBoardsQuerySchema.parse(request.query);
      const boards = await service.list(context, projectId, {
        archived: query.archived === "all" ? "all" : query.archived === "true",
        ...(query.favorite === undefined ? {} : { favorite: query.favorite === "true" }),
      });

      response.status(200).json({ boards: boards.map(publicBoard) });
    },

    async get(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const board = await service.get(context, boardId);

      response.status(200).json({ board: publicBoard(board) });
    },

    async create(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const input = createBoardRequestSchema.parse(request.body);
      const board = await service.create(context, projectId, input);

      response.status(201).json({ board: publicBoard(board) });
    },

    async update(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const input = updateBoardRequestSchema.parse(request.body);
      const board = await service.update(context, boardId, input);

      response.status(200).json({ board: publicBoard(board) });
    },

    async archive(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const input = archiveBoardRequestSchema.parse(request.body ?? {});
      const board = await service.archive(context, boardId, input.archived);

      response.status(200).json({ board: publicBoard(board) });
    },

    async favorite(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const input = favoriteBoardRequestSchema.parse(request.body);
      const board = await service.favorite(context, boardId, input);

      response.status(200).json({ board: publicBoard(board) });
    },

    async remove(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);

      await service.remove(context, boardId);

      response.status(204).send();
    },
  };
}
