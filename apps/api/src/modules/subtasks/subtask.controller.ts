import { cardParamsSchema } from "../../lib/contracts/cards.js";
import {
  createSubtaskRequestSchema,
  subtaskParamsSchema,
  updateSubtaskRequestSchema,
} from "../../lib/contracts/subtasks.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { SubtaskRecord } from "./subtask.repository.js";
import type { SubtaskService } from "./subtask.service.js";
import type { Request, Response } from "express";

function publicSubtask(subtask: SubtaskRecord) {
  return {
    id: subtask.id,
    title: subtask.title,
    completedAt: subtask.completedAt?.toISOString() ?? null,
    assignees: subtask.assignees.map((assignee) => ({
      userId: assignee.userId,
      name: assignee.name,
      email: assignee.email,
    })),
    createdAt: subtask.createdAt.toISOString(),
    updatedAt: subtask.updatedAt.toISOString(),
  };
}

export interface SubtaskController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createSubtaskController(service: SubtaskService): SubtaskController {
  return {
    async list(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const subtasks = await service.list(context, cardId);

      response.status(200).json({ subtasks: subtasks.map(publicSubtask) });
    },

    async create(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = createSubtaskRequestSchema.parse(request.body);
      const subtask = await service.create(context, cardId, input);

      response.status(201).json({ subtask: publicSubtask(subtask) });
    },

    async update(context, request, response) {
      const { subtaskId } = subtaskParamsSchema.parse(request.params);
      const input = updateSubtaskRequestSchema.parse(request.body);
      const subtask = await service.update(context, subtaskId, input);

      response.status(200).json({ subtask: publicSubtask(subtask) });
    },

    async remove(context, request, response) {
      const { subtaskId } = subtaskParamsSchema.parse(request.params);

      await service.remove(context, subtaskId);

      response.status(204).send();
    },
  };
}
