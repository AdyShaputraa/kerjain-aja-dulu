import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface ActivityActorRecord {
  id: string;
  name: string | null;
  email: string;
}

export interface ActivityRecord {
  id: string;
  verb: string;
  entityType: string;
  entityId: string;
  boardId: string | null;
  sprintId: string | null;
  cardId: string | null;
  metadata: Prisma.JsonValue;
  createdAt: Date;
  actor: ActivityActorRecord;
}

export interface ActivityCardRecord {
  id: string;
  boardId: string;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface ActivityBoardRecord {
  id: string;
  projectId: string;
}

export interface ActivitySprintRecord {
  id: string;
  projectId: string;
}

export interface ActivityCursorRecord {
  createdAt: Date;
  id: string;
}

export interface ActivityPageOptions {
  limit: number;
  cursor?: ActivityCursorRecord;
}

export interface RecordActivityInput {
  eventId: string;
  organizationId: string;
  boardId: string | null;
  sprintId: string | null;
  cardId: string | null;
  actorId: string;
  verb: string;
  entityType: string;
  entityId: string;
  metadata: Prisma.InputJsonValue;
  createdAt: Date;
}

export interface ActivityServiceRepository {
  findCard(tenant: TenantContext, cardId: string): Promise<ActivityCardRecord | null>;
  findBoard(tenant: TenantContext, boardId: string): Promise<ActivityBoardRecord | null>;
  findSprint(tenant: TenantContext, sprintId: string): Promise<ActivitySprintRecord | null>;
  listBySprint(
    tenant: TenantContext,
    sprintId: string,
    options: ActivityPageOptions,
  ): Promise<ActivityRecord[]>;
  listByBoard(
    tenant: TenantContext,
    boardId: string,
    options: ActivityPageOptions,
  ): Promise<ActivityRecord[]>;
  listByCard(
    tenant: TenantContext,
    cardId: string,
    options: ActivityPageOptions,
  ): Promise<ActivityRecord[]>;
  record(input: RecordActivityInput): Promise<void>;
}

const activitySelect = {
  id: true,
  verb: true,
  entityType: true,
  entityId: true,
  boardId: true,
  sprintId: true,
  cardId: true,
  metadata: true,
  createdAt: true,
  actor: { select: { id: true, name: true, email: true } },
} satisfies Prisma.ActivitySelect;

function cursorWhere(cursor: ActivityCursorRecord | undefined): Prisma.ActivityWhereInput {
  if (!cursor) {
    return {};
  }

  return {
    OR: [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ],
  };
}

export const activityServiceRepository: ActivityServiceRepository = {
  async findCard(tenant, cardId) {
    const card = await prisma.card.findFirst({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { board: { deletedAt: null } },
      },
      select: {
        id: true,
        boardId: true,
        list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
      },
    });

    if (!card) {
      return null;
    }

    return {
      id: card.id,
      boardId: card.boardId,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
    };
  },

  findBoard(tenant, boardId) {
    return prisma.board.findFirst({
      where: {
        id: boardId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: { id: true, projectId: true },
    });
  },

  findSprint(tenant, sprintId) {
    return prisma.sprint.findFirst({
      where: {
        id: sprintId,
        ...tenantWhere(tenant),
        project: { deletedAt: null },
      },
      select: { id: true, projectId: true },
    });
  },

  listByBoard(tenant, boardId, options) {
    return prisma.activity.findMany({
      where: {
        ...tenantWhere(tenant),
        boardId,
        ...cursorWhere(options.cursor),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: options.limit + 1,
      select: activitySelect,
    });
  },

  listBySprint(tenant, sprintId, options) {
    return prisma.activity.findMany({
      where: {
        ...tenantWhere(tenant),
        sprintId,
        ...cursorWhere(options.cursor),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: options.limit + 1,
      select: activitySelect,
    });
  },

  listByCard(tenant, cardId, options) {
    return prisma.activity.findMany({
      where: {
        ...tenantWhere(tenant),
        cardId,
        ...cursorWhere(options.cursor),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: options.limit + 1,
      select: activitySelect,
    });
  },

  async record(input) {
    try {
      await prisma.activity.create({ data: input });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        (error as { code?: unknown }).code === "P2002"
      ) {
        return;
      }

      throw error;
    }
  },
};
