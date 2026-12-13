import {
  allocateBacklogRanks,
  lockProjectBacklog,
  rebalanceBacklog,
} from "../../lib/backlog-rank.js";
import { PositionExhaustedError, positionBetween } from "../../lib/fractional-index.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { CardType, Prisma, SprintStatus } from "@prisma/client";

export interface BacklogCardRecord {
  id: string;
  boardId: string;
  listId: string;
  sprintId: string | null;
  parentCardId: string | null;
  isSubtask: boolean;
  type: CardType;
  title: string;
  description: string | null;
  position: string;
  backlogRank: string | null;
  dueDate: Date | null;
  completedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  projectId: string;
  boardName: string;
  listName: string;
}

export interface BacklogCardContext {
  id: string;
  boardId: string;
  listId: string;
  projectId: string;
  sprintId: string | null;
  parentCardId: string | null;
  isSubtask: boolean;
  type: CardType;
  title: string;
  description: string | null;
  position: string;
  backlogRank: string | null;
  dueDate: Date | null;
  completedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BacklogSprintRecord {
  id: string;
  projectId: string;
  name: string;
  status: SprintStatus;
}

export interface BacklogAnchors {
  beforeId: string | null;
  afterId: string | null;
}

export interface BacklogServiceRepository {
  list(tenant: TenantContext, projectId: string): Promise<BacklogCardRecord[]>;
  findCardContext(tenant: TenantContext, cardId: string): Promise<BacklogCardContext | null>;
  findSprint(tenant: TenantContext, sprintId: string): Promise<BacklogSprintRecord | null>;
  assignToSprint(
    tenant: TenantContext,
    card: BacklogCardContext,
    sprint: BacklogSprintRecord,
  ): Promise<BacklogCardContext | null>;
  moveToBacklog(tenant: TenantContext, card: BacklogCardContext): Promise<BacklogCardContext>;
  reorder(
    tenant: TenantContext,
    card: BacklogCardContext,
    anchors: BacklogAnchors,
  ): Promise<BacklogCardContext>;
}

const backlogCardSelect = {
  id: true,
  boardId: true,
  listId: true,
  sprintId: true,
  parentCardId: true,
  isSubtask: true,
  type: true,
  title: true,
  description: true,
  position: true,
  backlogRank: true,
  dueDate: true,
  completedAt: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  board: { select: { name: true } },
  list: { select: { name: true, board: { select: { projectId: true } } } },
} satisfies Prisma.CardSelect;

const cardContextSelect = {
  id: true,
  boardId: true,
  listId: true,
  sprintId: true,
  parentCardId: true,
  isSubtask: true,
  type: true,
  title: true,
  description: true,
  position: true,
  backlogRank: true,
  dueDate: true,
  completedAt: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  list: {
    select: {
      board: { select: { projectId: true } },
    },
  },
} satisfies Prisma.CardSelect;

function mapBacklogCard(card: {
  id: string;
  boardId: string;
  listId: string;
  sprintId: string | null;
  parentCardId: string | null;
  isSubtask: boolean;
  type: CardType;
  title: string;
  description: string | null;
  position: string;
  backlogRank: string | null;
  dueDate: Date | null;
  completedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  board: { name: string };
  list: { name: string; board: { projectId: string } };
}): BacklogCardRecord {
  const { board, list, ...record } = card;

  return {
    ...record,
    projectId: list.board.projectId,
    boardName: board.name,
    listName: list.name,
  };
}

function mapCardContext(card: {
  id: string;
  boardId: string;
  listId: string;
  sprintId: string | null;
  parentCardId: string | null;
  isSubtask: boolean;
  type: CardType;
  title: string;
  description: string | null;
  position: string;
  backlogRank: string | null;
  dueDate: Date | null;
  completedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  list: { board: { projectId: string } };
}): BacklogCardContext {
  const { list, ...record } = card;

  return { ...record, projectId: list.board.projectId };
}

async function findCardContext(
  tenant: TenantContext,
  cardId: string,
): Promise<BacklogCardContext | null> {
  const card = await prisma.card.findFirst({
    where: {
      id: cardId,
      ...tenantWhere(tenant),
      deletedAt: null,
      list: { archivedAt: null, board: { deletedAt: null } },
    },
    select: cardContextSelect,
  });

  return card ? mapCardContext(card) : null;
}

async function findCardInTransaction(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  cardId: string,
): Promise<BacklogCardContext | null> {
  const card = await tx.card.findFirst({
    where: {
      id: cardId,
      ...tenantWhere(tenant),
      deletedAt: null,
      list: { archivedAt: null, board: { deletedAt: null } },
    },
    select: cardContextSelect,
  });

  return card ? mapCardContext(card) : null;
}

interface BacklogRankRow {
  id: string;
  backlogRank: string | null;
}

function resolveBounds(
  cards: BacklogRankRow[],
  anchors: BacklogAnchors,
  cardId: string,
): { lower: string | null; upper: string | null } {
  if (anchors.beforeId !== null && anchors.beforeId === anchors.afterId) {
    throw new InvalidMoveBoundsError("inverted_bounds");
  }

  if (anchors.beforeId === cardId || anchors.afterId === cardId) {
    throw new InvalidMoveBoundsError("self_reference");
  }

  if (anchors.beforeId === null && anchors.afterId === null) {
    const last = cards.at(-1);

    return { lower: last?.backlogRank ?? null, upper: null };
  }

  const ids = [anchors.beforeId, anchors.afterId].filter(
    (value): value is string => value !== null,
  );

  if (ids.length !== new Set(ids).size) {
    throw new InvalidMoveBoundsError("inverted_bounds");
  }

  const indexById = new Map(cards.map((card, index) => [card.id, index]));

  for (const id of ids) {
    if (!indexById.has(id)) {
      throw new InvalidMoveBoundsError("anchor_not_found");
    }
  }

  if (anchors.beforeId !== null && anchors.afterId !== null) {
    const beforeIndex = indexById.get(anchors.beforeId) as number;
    const afterIndex = indexById.get(anchors.afterId) as number;

    if (beforeIndex >= afterIndex) {
      throw new InvalidMoveBoundsError("inverted_bounds");
    }

    const lower = cards[beforeIndex]?.backlogRank ?? null;
    const upper = cards[afterIndex]?.backlogRank ?? null;

    if (lower === null || upper === null) {
      throw new InvalidMoveBoundsError("anchor_not_found");
    }

    return { lower, upper };
  }

  if (anchors.beforeId !== null) {
    const index = indexById.get(anchors.beforeId) as number;
    const lower = cards[index]?.backlogRank ?? null;

    if (lower === null) {
      throw new InvalidMoveBoundsError("anchor_not_found");
    }

    return { lower, upper: cards[index + 1]?.backlogRank ?? null };
  }

  const index = indexById.get(anchors.afterId as string) as number;
  const upper = cards[index]?.backlogRank ?? null;

  if (upper === null) {
    throw new InvalidMoveBoundsError("anchor_not_found");
  }

  return { lower: cards[index - 1]?.backlogRank ?? null, upper };
}

async function reorderInTransaction(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  card: BacklogCardContext,
  anchors: BacklogAnchors,
  allowRebalance: boolean,
): Promise<string> {
  const missingRanks = await tx.card.count({
    where: {
      ...tenantWhere(tenant),
      sprintId: null,
      parentCardId: null,
      deletedAt: null,
      backlogRank: null,
      board: { projectId: card.projectId, deletedAt: null },
    },
  });

  if (missingRanks > 0) {
    await rebalanceBacklog(tx, tenant, card.projectId);
  }

  const cards = await tx.card.findMany({
    where: {
      ...tenantWhere(tenant),
      sprintId: null,
      parentCardId: null,
      deletedAt: null,
      backlogRank: { not: null },
      board: { projectId: card.projectId, deletedAt: null },
      id: { not: card.id },
    },
    orderBy: [{ backlogRank: "asc" }, { createdAt: "asc" }],
    select: { id: true, backlogRank: true },
  });
  const bounds = resolveBounds(cards, anchors, card.id);

  try {
    return positionBetween(bounds.lower, bounds.upper);
  } catch (error) {
    if (!(error instanceof PositionExhaustedError) || !allowRebalance) {
      throw error;
    }

    await rebalanceBacklog(tx, tenant, card.projectId);

    return reorderInTransaction(tx, tenant, card, anchors, false);
  }
}

export const backlogServiceRepository: BacklogServiceRepository = {
  async list(tenant, projectId) {
    const cards = await prisma.card.findMany({
      where: {
        ...tenantWhere(tenant),
        sprintId: null,
        parentCardId: null,
        deletedAt: null,
        list: { archivedAt: null, board: { projectId, archivedAt: null, deletedAt: null } },
      },
      orderBy: [{ backlogRank: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
      select: backlogCardSelect,
    });

    return cards.map(mapBacklogCard);
  },

  findCardContext,

  findSprint(tenant, sprintId) {
    return prisma.sprint.findFirst({
      where: {
        id: sprintId,
        ...tenantWhere(tenant),
        project: { deletedAt: null },
      },
      select: { id: true, projectId: true, name: true, status: true },
    });
  },

  async assignToSprint(tenant, card, sprint) {
    return prisma.$transaction(async (tx) => {
      await lockProjectBacklog(tx, tenant, card.projectId);

      const updated = await tx.card.updateMany({
        where: {
          id: card.id,
          ...tenantWhere(tenant),
          parentCardId: null,
          deletedAt: null,
          list: { archivedAt: null, board: { deletedAt: null } },
        },
        data: { sprintId: sprint.id, backlogRank: null },
      });

      if (updated.count === 0) {
        return null;
      }

      return findCardInTransaction(tx, tenant, card.id);
    });
  },

  async moveToBacklog(tenant, card) {
    return prisma.$transaction(async (tx) => {
      await lockProjectBacklog(tx, tenant, card.projectId);

      const [rank] = await allocateBacklogRanks(tx, tenant, card.projectId, 1);

      await tx.card.update({
        where: { id: card.id },
        data: { sprintId: null, backlogRank: rank ?? null },
      });

      const updated = await findCardInTransaction(tx, tenant, card.id);

      if (updated === null) {
        throw new Error("The card disappeared while moving it to the backlog.");
      }

      return updated;
    });
  },

  async reorder(tenant, card, anchors) {
    return prisma.$transaction(async (tx) => {
      await lockProjectBacklog(tx, tenant, card.projectId);

      const rank = await reorderInTransaction(tx, tenant, card, anchors, true);

      await tx.card.update({
        where: { id: card.id },
        data: { backlogRank: rank },
      });

      const updated = await findCardInTransaction(tx, tenant, card.id);

      if (updated === null) {
        throw new Error("The card disappeared while reordering the backlog.");
      }

      return updated;
    });
  },
};
