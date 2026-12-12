import {
  boardParamsSchema,
  createListRequestSchema,
  listParamsSchema,
  moveListRequestSchema,
  updateListRequestSchema,
} from "../../lib/contracts/lists.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ListRecord } from "./list.repository.js";
import type { ListService } from "./list.service.js";
import type { Request, Response } from "express";

function publicList(list: ListRecord) {
  return {
    id: list.id,
    boardId: list.boardId,
    name: list.name,
    position: list.position,
    archivedAt: list.archivedAt?.toISOString() ?? null,
    createdAt: list.createdAt.toISOString(),
    updatedAt: list.updatedAt.toISOString(),
  };
}

export interface ListController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  move(context: AuthContext, request: Request, response: Response): Promise<void>;
  archive(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createListController(service: ListService): ListController {
  return {
    async list(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const lists = await service.list(context, boardId);

      response.status(200).json({ lists: lists.map(publicList) });
    },

    async create(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const input = createListRequestSchema.parse(request.body);
      const list = await service.create(context, boardId, input);

      response.status(201).json({ list: publicList(list) });
    },

    async update(context, request, response) {
      const { listId } = listParamsSchema.parse(request.params);
      const input = updateListRequestSchema.parse(request.body);
      const list = await service.update(context, listId, input);

      response.status(200).json({ list: publicList(list) });
    },

    async move(context, request, response) {
      const { listId } = listParamsSchema.parse(request.params);
      const input = moveListRequestSchema.parse(request.body ?? {});
      const list = await service.move(context, listId, input);

      response.status(200).json({ list: publicList(list) });
    },

    async archive(context, request, response) {
      const { listId } = listParamsSchema.parse(request.params);

      await service.archive(context, listId);

      response.status(204).send();
    },
  };
}
