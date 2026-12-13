import { activityQuerySchema } from "../../lib/contracts/activities.js";
import { boardParamsSchema } from "../../lib/contracts/boards.js";
import { cardParamsSchema } from "../../lib/contracts/cards.js";
import { sprintParamsSchema } from "../../lib/contracts/sprints.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ActivityRecord } from "./activity.repository.js";
import type { ActivityService } from "./activity.service.js";
import type { Request, Response } from "express";

function publicActivity(activity: ActivityRecord) {
  return {
    id: activity.id,
    verb: activity.verb,
    entityType: activity.entityType,
    entityId: activity.entityId,
    boardId: activity.boardId,
    sprintId: activity.sprintId,
    cardId: activity.cardId,
    actor: {
      id: activity.actor.id,
      name: activity.actor.name,
      email: activity.actor.email,
    },
    metadata: activity.metadata,
    createdAt: activity.createdAt.toISOString(),
  };
}

export interface ActivityController {
  listForCard(context: AuthContext, request: Request, response: Response): Promise<void>;
  listForBoard(context: AuthContext, request: Request, response: Response): Promise<void>;
  listForSprint(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createActivityController(service: ActivityService): ActivityController {
  return {
    async listForCard(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const query = activityQuerySchema.parse(request.query);
      const page = await service.listForCard(context, cardId, query);

      response.status(200).json({
        activities: page.activities.map(publicActivity),
        nextCursor: page.nextCursor,
      });
    },

    async listForBoard(context, request, response) {
      const { boardId } = boardParamsSchema.parse(request.params);
      const query = activityQuerySchema.parse(request.query);
      const page = await service.listForBoard(context, boardId, query);

      response.status(200).json({
        activities: page.activities.map(publicActivity),
        nextCursor: page.nextCursor,
      });
    },

    async listForSprint(context, request, response) {
      const { sprintId } = sprintParamsSchema.parse(request.params);
      const query = activityQuerySchema.parse(request.query);
      const page = await service.listForSprint(context, sprintId, query);

      response.status(200).json({
        activities: page.activities.map(publicActivity),
        nextCursor: page.nextCursor,
      });
    },
  };
}
