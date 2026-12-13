import { projectParamsSchema } from "../../lib/contracts/projects.js";
import { viewCalendarQuerySchema, viewListQuerySchema } from "../../lib/contracts/views.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ViewCardRecord, ViewCustomFieldRecord, ViewLabelRecord } from "./view.repository.js";
import type { ViewService } from "./view.service.js";
import type { Request, Response } from "express";

function publicAssignee(assignee: ViewCardRecord["assignees"][number]) {
  return {
    userId: assignee.userId,
    name: assignee.name,
    email: assignee.email,
  };
}

function publicLabel(label: ViewLabelRecord) {
  return {
    id: label.id,
    boardId: label.boardId,
    name: label.name,
    color: label.color,
    createdAt: label.createdAt.toISOString(),
    updatedAt: label.updatedAt.toISOString(),
  };
}

function publicCustomField(field: ViewCustomFieldRecord) {
  return {
    id: field.id,
    projectId: field.projectId,
    name: field.name,
    key: field.key,
    type: field.type,
    options: field.options,
    required: field.required,
    position: field.position,
    createdAt: field.createdAt.toISOString(),
    updatedAt: field.updatedAt.toISOString(),
  };
}

export function publicViewCard(card: ViewCardRecord) {
  return {
    id: card.id,
    title: card.title,
    boardId: card.boardId,
    boardName: card.boardName,
    listId: card.listId,
    listName: card.listName,
    type: card.type,
    dueDate: card.dueDate?.toISOString() ?? null,
    completedAt: card.completedAt?.toISOString() ?? null,
    updatedAt: card.updatedAt.toISOString(),
    assignees: card.assignees.map(publicAssignee),
    labels: card.labels.map(publicLabel),
    customFields: card.customFields,
  };
}

export interface ViewController {
  filters(context: AuthContext, request: Request, response: Response): Promise<void>;
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  calendar(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createViewController(service: ViewService): ViewController {
  return {
    async filters(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const filters = await service.filters(context, projectId);

      response.status(200).json({
        members: filters.members,
        labels: filters.labels.map(publicLabel),
        customFields: filters.customFields.map(publicCustomField),
      });
    },

    async list(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const query = viewListQuerySchema.parse(request.query);
      const page = await service.list(context, projectId, query);

      response.status(200).json({
        cards: page.cards.map(publicViewCard),
        nextCursor: page.nextCursor,
        total: page.total,
        sort: page.sort,
        direction: page.direction,
      });
    },

    async calendar(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const query = viewCalendarQuerySchema.parse(request.query);
      const calendar = await service.calendar(context, projectId, query);

      response.status(200).json({
        timezone: calendar.timezone,
        from: calendar.from,
        to: calendar.to,
        days: calendar.days.map((day) => ({
          date: day.date,
          cards: day.cards.map(publicViewCard),
        })),
      });
    },
  };
}
