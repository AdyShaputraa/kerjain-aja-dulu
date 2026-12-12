import { boardParamsSchema } from "../../lib/contracts/boards.js";
import {
  cardLabelParamsSchema,
  createLabelRequestSchema,
  labelParamsSchema,
  updateLabelRequestSchema,
} from "../../lib/contracts/labels.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { LabelRecord } from "./label.repository.js";
import type { LabelService } from "./label.service.js";
import type { Request, Response } from "express";

function publicLabel(label: LabelRecord) {
  return {
    id: label.id,
    boardId: label.boardId,
    name: label.name,
    color: label.color,
    createdAt: label.createdAt.toISOString(),
    updatedAt: label.updatedAt.toISOString(),
  };
}

export interface LabelController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
  addToCard(context: AuthContext, request: Request, response: Response): Promise<void>;
  removeFromCard(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createLabelController(service: LabelService): LabelController {
  return {
    async list(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const labels = await service.list(context, boardId);

      response.status(200).json({ labels: labels.map(publicLabel) });
    },

    async create(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const input = createLabelRequestSchema.parse(request.body);
      const label = await service.create(context, boardId, input);

      response.status(201).json({ label: publicLabel(label) });
    },

    async update(context, request, response) {
      const { labelId } = labelParamsSchema.parse(request.params);
      const input = updateLabelRequestSchema.parse(request.body);
      const label = await service.update(context, labelId, input);

      response.status(200).json({ label: publicLabel(label) });
    },

    async remove(context, request, response) {
      const { labelId } = labelParamsSchema.parse(request.params);

      await service.remove(context, labelId);

      response.status(204).send();
    },

    async addToCard(context, request, response) {
      const { cardId, labelId } = cardLabelParamsSchema.parse(request.params);

      await service.addToCard(context, cardId, labelId);

      response.status(204).send();
    },

    async removeFromCard(context, request, response) {
      const { cardId, labelId } = cardLabelParamsSchema.parse(request.params);

      await service.removeFromCard(context, cardId, labelId);

      response.status(204).send();
    },
  };
}
