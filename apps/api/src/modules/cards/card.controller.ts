import {
  cardParamsSchema,
  createCardRequestSchema,
  listParamsSchema,
  moveCardRequestSchema,
  updateCardRequestSchema,
} from "../../lib/contracts/cards.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { CardRecord } from "./card.repository.js";
import type { CardService } from "./card.service.js";
import type { Request, Response } from "express";

function publicCard(card: CardRecord) {
  return {
    id: card.id,
    boardId: card.boardId,
    listId: card.listId,
    title: card.title,
    description: card.description,
    position: card.position,
    dueDate: card.dueDate?.toISOString() ?? null,
    createdById: card.createdById,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}

export interface CardController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  move(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createCardController(service: CardService): CardController {
  return {
    async list(context, request, response) {
      const { listId } = listParamsSchema.parse(request.params);
      const cards = await service.list(context, listId);

      response.status(200).json({ cards: cards.map(publicCard) });
    },

    async create(context, request, response) {
      const { listId } = listParamsSchema.parse(request.params);
      const input = createCardRequestSchema.parse(request.body);
      const card = await service.create(context, listId, input);

      response.status(201).json({ card: publicCard(card) });
    },

    async update(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = updateCardRequestSchema.parse(request.body);
      const card = await service.update(context, cardId, input);

      response.status(200).json({ card: publicCard(card) });
    },

    async move(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = moveCardRequestSchema.parse(request.body);
      const card = await service.move(context, cardId, input);

      response.status(200).json({ card: publicCard(card) });
    },

    async remove(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);

      await service.remove(context, cardId);

      response.status(204).send();
    },
  };
}
