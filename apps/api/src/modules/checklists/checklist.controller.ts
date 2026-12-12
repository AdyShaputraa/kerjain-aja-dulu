import {
  checklistCardParamsSchema,
  checklistItemParamsSchema,
  createChecklistItemRequestSchema,
  moveChecklistItemRequestSchema,
  updateChecklistItemRequestSchema,
} from "../../lib/contracts/checklists.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ChecklistItemRecord } from "./checklist.repository.js";
import type { ChecklistService } from "./checklist.service.js";
import type { Request, Response } from "express";

function publicItem(item: ChecklistItemRecord) {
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

export interface ChecklistController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
  move(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createChecklistController(service: ChecklistService): ChecklistController {
  return {
    async list(context, request, response) {
      const { cardId } = checklistCardParamsSchema.parse(request.params);
      const items = await service.list(context, cardId);

      response.status(200).json({ items: items.map(publicItem) });
    },

    async create(context, request, response) {
      const { cardId } = checklistCardParamsSchema.parse(request.params);
      const input = createChecklistItemRequestSchema.parse(request.body);
      const item = await service.create(context, cardId, input);

      response.status(201).json({ item: publicItem(item) });
    },

    async update(context, request, response) {
      const { itemId } = checklistItemParamsSchema.parse(request.params);
      const input = updateChecklistItemRequestSchema.parse(request.body);
      const item = await service.update(context, itemId, input);

      response.status(200).json({ item: publicItem(item) });
    },

    async remove(context, request, response) {
      const { itemId } = checklistItemParamsSchema.parse(request.params);

      await service.remove(context, itemId);

      response.status(204).send();
    },

    async move(context, request, response) {
      const { itemId } = checklistItemParamsSchema.parse(request.params);
      const input = moveChecklistItemRequestSchema.parse(request.body);
      const item = await service.move(context, itemId, input);

      response.status(200).json({ item: publicItem(item) });
    },
  };
}
