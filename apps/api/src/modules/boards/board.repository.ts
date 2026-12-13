import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { BoardBackgroundPreset, CardType, CustomFieldType, Prisma } from "@prisma/client";

export interface BoardRecord {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  backgroundPreset: BoardBackgroundPreset;
  archivedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardWithFavoriteRecord extends BoardRecord {
  isFavorite: boolean;
}

export interface SnapshotListRecord {
  id: string;
  boardId: string;
  name: string;
  position: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SnapshotCardRecord {
  id: string;
  boardId: string;
  listId: string;
  sprintId: string | null;
  type: CardType;
  title: string;
  position: string;
  backlogRank: string | null;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardCustomFieldFilter {
  fieldId: string;
  type: CustomFieldType;
  value: string | number;
}

export interface BoardCustomFieldRecord {
  id: string;
  key: string;
  type: CustomFieldType;
  options: string[];
  position: string;
}

export interface SnapshotCardFilters {
  assigneeIds: string[];
  labelIds: string[];
  due?: { from: Date; to: Date } | { none: true };
  customFields: BoardCustomFieldFilter[];
}

export interface BoardSnapshotContent {
  lists: SnapshotListRecord[];
  cards: SnapshotCardRecord[];
  version: Date;
}

export interface BoardListFilters {
  archived: boolean | "all";
  favorite?: boolean;
}

export interface CreateBoardRecordInput {
  name: string;
  description: string | null;
  backgroundPreset: BoardBackgroundPreset;
}

export interface UpdateBoardRecordInput {
  name?: string;
  description?: string | null;
  backgroundPreset?: BoardBackgroundPreset;
}

export interface BoardServiceRepository {
  list(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    filters: BoardListFilters,
  ): Promise<BoardWithFavoriteRecord[]>;
  findById(
    tenant: TenantContext,
    boardId: string,
    userId: string,
  ): Promise<BoardWithFavoriteRecord | null>;
  create(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    input: CreateBoardRecordInput,
  ): Promise<BoardRecord>;
  update(
    tenant: TenantContext,
    boardId: string,
    userId: string,
    input: UpdateBoardRecordInput,
  ): Promise<BoardWithFavoriteRecord | null>;
  setArchived(
    tenant: TenantContext,
    boardId: string,
    userId: string,
    archivedAt: Date | null,
  ): Promise<BoardWithFavoriteRecord | null>;
  setFavorite(
    tenant: TenantContext,
    boardId: string,
    userId: string,
    favorite: boolean,
  ): Promise<void>;
  softDelete(tenant: TenantContext, boardId: string): Promise<boolean>;
  snapshotContent(
    tenant: TenantContext,
    boardId: string,
    filters: SnapshotCardFilters,
  ): Promise<BoardSnapshotContent>;
  findActiveMemberIds(tenant: TenantContext, userIds: string[]): Promise<string[]>;
  findBoardLabelIds(tenant: TenantContext, boardId: string, labelIds: string[]): Promise<string[]>;
  findProjectCustomFields(
    tenant: TenantContext,
    projectId: string,
  ): Promise<BoardCustomFieldRecord[]>;
  findOrganizationTimezone(tenant: TenantContext): Promise<string>;
}

const boardSelect = {
  id: true,
  projectId: true,
  name: true,
  description: true,
  backgroundPreset: true,
  archivedAt: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BoardSelect;

function customFieldClause(filter: BoardCustomFieldFilter): Prisma.CardWhereInput {
  if (filter.type === "number") {
    return {
      customFieldValues: {
        some: { fieldId: filter.fieldId, valueNumber: filter.value as number },
      },
    };
  }

  if (filter.type === "date") {
    const start = new Date(`${filter.value as string}T00:00:00.000Z`);

    return {
      customFieldValues: {
        some: {
          fieldId: filter.fieldId,
          valueDate: { gte: start, lt: new Date(start.getTime() + 24 * 60 * 60 * 1000) },
        },
      },
    };
  }

  if (filter.type === "select") {
    return {
      customFieldValues: {
        some: { fieldId: filter.fieldId, valueOption: filter.value as string },
      },
    };
  }

  return {
    customFieldValues: {
      some: {
        fieldId: filter.fieldId,
        valueText: { contains: filter.value as string, mode: "insensitive" },
      },
    },
  };
}

function snapshotCardWhere(
  tenant: TenantContext,
  boardId: string,
  filters: SnapshotCardFilters,
): Prisma.CardWhereInput {
  return {
    ...tenantWhere(tenant),
    boardId,
    parentCardId: null,
    deletedAt: null,
    list: { archivedAt: null, board: { deletedAt: null } },
    ...(filters.assigneeIds.length > 0
      ? { assignees: { some: { userId: { in: filters.assigneeIds } } } }
      : {}),
    ...(filters.labelIds.length > 0
      ? { labels: { some: { labelId: { in: filters.labelIds } } } }
      : {}),
    ...(filters.customFields.length > 0
      ? { AND: filters.customFields.map((filter) => customFieldClause(filter)) }
      : {}),
    ...(filters.due === undefined
      ? {}
      : "none" in filters.due
        ? { dueDate: null }
        : { dueDate: { gte: filters.due.from, lt: filters.due.to } }),
  };
}

function archivedFilter(archived: boolean | "all"): Prisma.BoardWhereInput {
  if (archived === "all") {
    return {};
  }

  return { archivedAt: archived ? { not: null } : null };
}

async function findVisibleBoard(
  tenant: TenantContext,
  boardId: string,
  userId: string,
): Promise<BoardWithFavoriteRecord | null> {
  const board = await prisma.board.findFirst({
    where: {
      id: boardId,
      ...tenantWhere(tenant),
      deletedAt: null,
    },
    select: {
      ...boardSelect,
      favorites: {
        where: { userId },
        select: { userId: true },
      },
    },
  });

  if (!board) {
    return null;
  }

  const { favorites, ...record } = board;

  return { ...record, isFavorite: favorites.length > 0 };
}

export const boardServiceRepository: BoardServiceRepository = {
  async list(tenant, projectId, userId, filters) {
    const boards = await prisma.board.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
        deletedAt: null,
        ...archivedFilter(filters.archived),
        ...(filters.favorite === undefined
          ? {}
          : {
              favorites: filters.favorite ? { some: { userId } } : { none: { userId } },
            }),
      },
      orderBy: { createdAt: "desc" },
      select: {
        ...boardSelect,
        favorites: {
          where: { userId },
          select: { userId: true },
        },
      },
    });

    return boards.map(({ favorites, ...board }) => ({
      ...board,
      isFavorite: favorites.length > 0,
    }));
  },

  findById(tenant, boardId, userId) {
    return findVisibleBoard(tenant, boardId, userId);
  },

  async create(tenant, projectId, userId, input) {
    return prisma.board.create({
      data: {
        ...tenantWhere(tenant),
        projectId,
        name: input.name,
        description: input.description,
        backgroundPreset: input.backgroundPreset,
        createdById: userId,
      },
      select: boardSelect,
    });
  },

  async update(tenant, boardId, userId, input) {
    const result = await prisma.board.updateMany({
      where: {
        id: boardId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.backgroundPreset !== undefined
          ? { backgroundPreset: input.backgroundPreset }
          : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return findVisibleBoard(tenant, boardId, userId);
  },

  async setArchived(tenant, boardId, userId, archivedAt) {
    const result = await prisma.board.updateMany({
      where: {
        id: boardId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: { archivedAt },
    });

    if (result.count === 0) {
      return null;
    }

    return findVisibleBoard(tenant, boardId, userId);
  },

  async setFavorite(tenant, boardId, userId, favorite) {
    if (favorite) {
      await prisma.boardFavorite.upsert({
        where: { boardId_userId: { boardId, userId } },
        update: {},
        create: {
          boardId,
          userId,
        },
      });

      return;
    }

    await prisma.boardFavorite.deleteMany({
      where: {
        boardId,
        userId,
        board: tenantWhere(tenant),
      },
    });
  },

  async softDelete(tenant, boardId) {
    const result = await prisma.board.updateMany({
      where: {
        id: boardId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });

    return result.count > 0;
  },

  snapshotContent(tenant, boardId, filters) {
    const cardWhere = snapshotCardWhere(tenant, boardId, filters);

    return prisma
      .$transaction([
        prisma.list.findMany({
          where: {
            ...tenantWhere(tenant),
            boardId,
            archivedAt: null,
          },
          orderBy: { position: "asc" },
          select: {
            id: true,
            boardId: true,
            name: true,
            position: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.card.findMany({
          where: cardWhere,
          orderBy: [{ listId: "asc" }, { position: "asc" }],
          select: {
            id: true,
            boardId: true,
            listId: true,
            sprintId: true,
            type: true,
            title: true,
            position: true,
            backlogRank: true,
            dueDate: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.list.aggregate({
          where: { ...tenantWhere(tenant), boardId },
          _max: { updatedAt: true },
        }),
        prisma.card.aggregate({
          where: cardWhere,
          _max: { updatedAt: true },
        }),
      ])
      .then(([lists, cards, listVersion, cardVersion]) => ({
        lists,
        cards,
        version: new Date(
          Math.max(
            listVersion._max.updatedAt?.getTime() ?? 0,
            cardVersion._max.updatedAt?.getTime() ?? 0,
          ),
        ),
      }));
  },

  async findActiveMemberIds(tenant, userIds) {
    if (userIds.length === 0) {
      return [];
    }

    const memberships = await prisma.membership.findMany({
      where: {
        ...tenantWhere(tenant),
        userId: { in: userIds },
        status: "active",
        user: { deletedAt: null },
      },
      select: { userId: true },
    });

    return memberships.map((membership) => membership.userId);
  },

  async findBoardLabelIds(tenant, boardId, labelIds) {
    if (labelIds.length === 0) {
      return [];
    }

    const labels = await prisma.label.findMany({
      where: {
        ...tenantWhere(tenant),
        boardId,
        id: { in: labelIds },
      },
      select: { id: true },
    });

    return labels.map((label) => label.id);
  },

  async findProjectCustomFields(tenant, projectId) {
    const fields = await prisma.customField.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        key: true,
        type: true,
        options: true,
        position: true,
      },
    });

    return fields.map((field) => ({
      ...field,
      options: Array.isArray(field.options)
        ? field.options.filter((option): option is string => typeof option === "string")
        : [],
    }));
  },

  async findOrganizationTimezone(tenant) {
    const organization = await prisma.organization.findFirst({
      where: { id: tenant.organizationId, deletedAt: null },
      select: { timezone: true },
    });

    return organization?.timezone ?? "UTC";
  },
};
