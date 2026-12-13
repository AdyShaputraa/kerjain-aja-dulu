import {
  assigneeParamsSchema,
  setAssigneesRequestSchema,
} from "../../lib/contracts/card-details.js";
import {
  cardParamsSchema,
  createCardRequestSchema,
  listParamsSchema,
  moveCardRequestSchema,
  updateCardRequestSchema,
} from "../../lib/contracts/cards.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CardAssigneeRecord,
  CardChecklistItemRecord,
  CardDetailRecord,
  CardLabelRecord,
  CardRecord,
} from "./card.repository.js";
import type { CardService } from "./card.service.js";
import type { Request, Response } from "express";

export function publicCard(card: CardRecord) {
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

function publicAssignee(assignee: CardAssigneeRecord) {
  return {
    userId: assignee.userId,
    name: assignee.name,
    email: assignee.email,
  };
}

function publicLabel(label: CardLabelRecord) {
  return {
    id: label.id,
    boardId: label.boardId,
    name: label.name,
    color: label.color,
    createdAt: label.createdAt.toISOString(),
    updatedAt: label.updatedAt.toISOString(),
  };
}

function publicChecklistItem(item: CardChecklistItemRecord) {
  return {
    id: item.id,
    cardId: item.cardId,
    content: item.content,
    position: item.position,
    completedAt: item.completedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

function publicCardDetail(card: CardDetailRecord) {
  return {
    ...publicCard(card),
    labels: card.labels.map(publicLabel),
    assignees: card.assignees.map(publicAssignee),
    checklistItems: card.checklistItems.map(publicChecklistItem),
    subtasks: card.subtasks.map((subtask) => ({
      id: subtask.id,
      title: subtask.title,
      completedAt: subtask.completedAt?.toISOString() ?? null,
      assignees: subtask.assignees.map(publicAssignee),
      createdAt: subtask.createdAt.toISOString(),
      updatedAt: subtask.updatedAt.toISOString(),
    })),
    customFields: card.customFields.map((field) => ({
      id: field.id,
      key: field.key,
      name: field.name,
      type: field.type,
      options: field.options,
      required: field.required,
      value: field.value,
    })),
  };
}

export interface CardController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  detail(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  move(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
  setAssignees(context: AuthContext, request: Request, response: Response): Promise<void>;
  addAssignee(context: AuthContext, request: Request, response: Response): Promise<void>;
  removeAssignee(context: AuthContext, request: Request, response: Response): Promise<void>;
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

    async detail(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const card = await service.detail(context, cardId);

      response.status(200).json({ card: publicCardDetail(card) });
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

    async setAssignees(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = setAssigneesRequestSchema.parse(request.body);
      const card = await service.setAssignees(context, cardId, input);

      response.status(200).json({ card: publicCardDetail(card) });
    },

    async addAssignee(context, request, response) {
      const { cardId, userId } = assigneeParamsSchema.parse(request.params);
      const card = await service.addAssignee(context, cardId, userId);

      response.status(200).json({ card: publicCardDetail(card) });
    },

    async removeAssignee(context, request, response) {
      const { cardId, userId } = assigneeParamsSchema.parse(request.params);
      const card = await service.removeAssignee(context, cardId, userId);

      response.status(200).json({ card: publicCardDetail(card) });
    },
  };
}
