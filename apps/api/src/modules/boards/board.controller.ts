import {
  archiveBoardRequestSchema,
  boardParamsSchema,
  boardSnapshotQuerySchema,
  createBoardRequestSchema,
  favoriteBoardRequestSchema,
  listBoardsQuerySchema,
  projectParamsSchema,
  updateBoardRequestSchema,
} from "../../lib/contracts/boards.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  BoardWithFavoriteRecord,
  SnapshotCardRecord,
  SnapshotListRecord,
} from "./board.repository.js";
import type { BoardService, BoardSnapshot } from "./board.service.js";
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

function publicSnapshotList(list: SnapshotListRecord) {
  return {
    id: list.id,
    boardId: list.boardId,
    name: list.name,
    position: list.position,
    createdAt: list.createdAt.toISOString(),
    updatedAt: list.updatedAt.toISOString(),
  };
}

function publicSnapshotCard(card: SnapshotCardRecord) {
  return {
    id: card.id,
    boardId: card.boardId,
    listId: card.listId,
    sprintId: card.sprintId,
    type: card.type,
    title: card.title,
    position: card.position,
    backlogRank: card.backlogRank,
    dueDate: card.dueDate?.toISOString() ?? null,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}

function publicSnapshot(snapshot: BoardSnapshot) {
  return {
    board: publicBoard(snapshot.board),
    lists: snapshot.lists.map(publicSnapshotList),
    cards: snapshot.cards.map(publicSnapshotCard),
    version: snapshot.version,
  };
}

function etagMatches(request: Request, etag: string): boolean {
  const header = request.headers["if-none-match"];

  if (typeof header !== "string") {
    return false;
  }

  return header
    .split(",")
    .map((value) => value.trim())
    .some((value) => value === etag || value === `W/${etag}` || value === "*");
}

export interface BoardController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  get(context: AuthContext, request: Request, response: Response): Promise<void>;
  snapshot(context: AuthContext, request: Request, response: Response): Promise<void>;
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

    async snapshot(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const query = boardSnapshotQuerySchema.parse(request.query);
      const snapshot = await service.snapshot(context, boardId, query);

      response.setHeader("ETag", snapshot.etag);
      response.setHeader("Cache-Control", "private, max-age=0, must-revalidate");

      if (etagMatches(request, snapshot.etag)) {
        response.status(304).send();
        return;
      }

      response.status(200).json({ snapshot: publicSnapshot(snapshot) });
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
