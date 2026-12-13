import {
  assignCardSprintRequestSchema,
  moveBacklogCardRequestSchema,
} from "../../lib/contracts/backlog.js";
import { cardParamsSchema } from "../../lib/contracts/cards.js";
import { projectParamsSchema } from "../../lib/contracts/sprints.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { BacklogCardContext, BacklogCardRecord } from "./backlog.repository.js";
import type { BacklogService } from "./backlog.service.js";
import type { Request, Response } from "express";

function publicCard(card: BacklogCardRecord | BacklogCardContext) {
  return {
    id: card.id,
    boardId: card.boardId,
    listId: card.listId,
    parentCardId: card.parentCardId,
    isSubtask: card.isSubtask,
    title: card.title,
    description: card.description,
    type: card.type,
    position: card.position,
    sprintId: card.sprintId,
    backlogRank: card.backlogRank,
    dueDate: card.dueDate?.toISOString() ?? null,
    completedAt: card.completedAt?.toISOString() ?? null,
    createdById: card.createdById,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}

export interface BacklogController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  assignToSprint(context: AuthContext, request: Request, response: Response): Promise<void>;
  moveToBacklog(context: AuthContext, request: Request, response: Response): Promise<void>;
  reorder(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createBacklogController(service: BacklogService): BacklogController {
  return {
    async list(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const cards = await service.list(context, projectId);

      response.status(200).json({
        cards: cards.map((card) => ({
          ...publicCard(card),
          boardName: card.boardName,
          listName: card.listName,
        })),
      });
    },

    async assignToSprint(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const { sprintId } = assignCardSprintRequestSchema.parse(request.body);
      const card = await service.assignToSprint(context, cardId, sprintId);

      response.status(200).json({ card: publicCard(card) });
    },

    async moveToBacklog(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const card = await service.moveToBacklog(context, cardId);

      response.status(200).json({ card: publicCard(card) });
    },

    async reorder(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = moveBacklogCardRequestSchema.parse(request.body);
      const card = await service.reorder(context, cardId, input);

      response.status(200).json({ card: publicCard(card) });
    },
  };
}
