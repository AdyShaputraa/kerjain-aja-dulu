import {
  completeSprintRequestSchema,
  createSprintRequestSchema,
  projectParamsSchema,
  sprintParamsSchema,
  startSprintRequestSchema,
  updateSprintRequestSchema,
} from "../../lib/contracts/sprints.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { SprintBoardRecord, SprintRecord } from "./sprint.repository.js";
import type { SprintService } from "./sprint.service.js";
import type { Request, Response } from "express";

export function publicSprint(sprint: SprintRecord) {
  return {
    id: sprint.id,
    projectId: sprint.projectId,
    name: sprint.name,
    goal: sprint.goal,
    startDate: sprint.startDate?.toISOString() ?? null,
    endDate: sprint.endDate?.toISOString() ?? null,
    status: sprint.status,
    cardCount: sprint.cardCount,
    createdById: sprint.createdById,
    createdAt: sprint.createdAt.toISOString(),
    updatedAt: sprint.updatedAt.toISOString(),
  };
}

function publicBoard(board: SprintBoardRecord) {
  return {
    sprint: publicSprint(board.sprint),
    boards: board.boards,
    lists: board.lists.map((list) => ({
      id: list.id,
      boardId: list.boardId,
      name: list.name,
      position: list.position,
      createdAt: list.createdAt.toISOString(),
      updatedAt: list.updatedAt.toISOString(),
    })),
    cards: board.cards.map((card) => ({
      id: card.id,
      boardId: card.boardId,
      listId: card.listId,
      sprintId: card.sprintId,
      type: card.type,
      title: card.title,
      position: card.position,
      backlogRank: card.backlogRank,
      dueDate: card.dueDate?.toISOString() ?? null,
      completedAt: card.completedAt?.toISOString() ?? null,
      createdAt: card.createdAt.toISOString(),
      updatedAt: card.updatedAt.toISOString(),
    })),
  };
}

export interface SprintController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
  start(context: AuthContext, request: Request, response: Response): Promise<void>;
  complete(context: AuthContext, request: Request, response: Response): Promise<void>;
  board(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createSprintController(service: SprintService): SprintController {
  return {
    async list(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const sprints = await service.list(context, projectId);

      response.status(200).json({ sprints: sprints.map(publicSprint) });
    },

    async create(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const input = createSprintRequestSchema.parse(request.body);
      const sprint = await service.create(context, projectId, input);

      response.status(201).json({ sprint: publicSprint(sprint) });
    },

    async update(context, request, response) {
      const { sprintId } = sprintParamsSchema.parse(request.params);
      const input = updateSprintRequestSchema.parse(request.body);
      const sprint = await service.update(context, sprintId, input);

      response.status(200).json({ sprint: publicSprint(sprint) });
    },

    async remove(context, request, response) {
      const { sprintId } = sprintParamsSchema.parse(request.params);

      await service.remove(context, sprintId);

      response.status(204).send();
    },

    async start(context, request, response) {
      const { sprintId } = sprintParamsSchema.parse(request.params);
      const input = startSprintRequestSchema.parse(request.body ?? {});
      const sprint = await service.start(context, sprintId, input);

      response.status(200).json({ sprint: publicSprint(sprint) });
    },

    async complete(context, request, response) {
      const { sprintId } = sprintParamsSchema.parse(request.params);
      const input = completeSprintRequestSchema.parse(request.body ?? {});
      const sprint = await service.complete(context, sprintId, input);

      response.status(200).json({ sprint: publicSprint(sprint) });
    },

    async board(context, request, response) {
      const { sprintId } = sprintParamsSchema.parse(request.params);
      const board = await service.board(context, sprintId);

      response.status(200).json({ board: publicBoard(board) });
    },
  };
}
