import { INITIAL_POSITION, positionBetween } from "../../lib/fractional-index.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface ChecklistItemRecord {
  id: string;
  cardId: string;
  content: string;
  position: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChecklistCardRecord {
  id: string;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface ChecklistItemWithCardRecord extends ChecklistItemRecord {
  projectId: string;
  listArchivedAt: Date | null;
}

export interface ChecklistMoveBounds {
  beforeId: string | null;
  afterId: string | null;
}

export interface UpdateChecklistRecordInput {
  content?: string;
  completedAt?: Date | null;
}

export interface ChecklistServiceRepository {
  findCard(tenant: TenantContext, cardId: string): Promise<ChecklistCardRecord | null>;
  list(tenant: TenantContext, cardId: string): Promise<ChecklistItemRecord[]>;
  findItem(tenant: TenantContext, itemId: string): Promise<ChecklistItemWithCardRecord | null>;
  create(tenant: TenantContext, cardId: string, content: string): Promise<ChecklistItemRecord>;
  update(
    tenant: TenantContext,
    itemId: string,
    input: UpdateChecklistRecordInput,
  ): Promise<ChecklistItemRecord | null>;
  remove(tenant: TenantContext, itemId: string): Promise<boolean>;
  move(
    tenant: TenantContext,
    itemId: string,
    cardId: string,
    bounds: ChecklistMoveBounds,
  ): Promise<ChecklistItemRecord | null>;
}

const checklistSelect = {
  id: true,
  cardId: true,
  content: true,
  position: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ChecklistItemSelect;

function visibleCardWhere(tenant: TenantContext): Prisma.CardWhereInput {
  return {
    ...tenantWhere(tenant),
    deletedAt: null,
    list: { board: { deletedAt: null } },
  };
}

export const checklistServiceRepository: ChecklistServiceRepository = {
  async findCard(tenant, cardId) {
    const card = await prisma.card.findFirst({
      where: { id: cardId, ...visibleCardWhere(tenant) },
      select: {
        id: true,
        list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
      },
    });

    if (!card) {
      return null;
    }

    return {
      id: card.id,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
    };
  },

  list(tenant, cardId) {
    return prisma.checklistItem.findMany({
      where: {
        ...tenantWhere(tenant),
        cardId,
        card: visibleCardWhere(tenant),
      },
      orderBy: { position: "asc" },
      select: checklistSelect,
    });
  },

  async findItem(tenant, itemId) {
    const item = await prisma.checklistItem.findFirst({
      where: {
        id: itemId,
        ...tenantWhere(tenant),
        card: visibleCardWhere(tenant),
      },
      select: {
        ...checklistSelect,
        card: {
          select: {
            list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
          },
        },
      },
    });

    if (!item) {
      return null;
    }

    const { card, ...record } = item;

    return {
      ...record,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
    };
  },

  async create(tenant, cardId, content) {
    return prisma.$transaction(async (tx) => {
      const last = await tx.checklistItem.findFirst({
        where: { ...tenantWhere(tenant), cardId },
        orderBy: { position: "desc" },
        select: { position: true },
      });

      return tx.checklistItem.create({
        data: {
          ...tenantWhere(tenant),
          cardId,
          content,
          position: last === null ? INITIAL_POSITION : positionBetween(last.position, null),
        },
        select: checklistSelect,
      });
    });
  },

  async update(tenant, itemId, input) {
    const result = await prisma.checklistItem.updateMany({
      where: {
        id: itemId,
        ...tenantWhere(tenant),
        card: visibleCardWhere(tenant),
      },
      data: {
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.completedAt !== undefined ? { completedAt: input.completedAt } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return prisma.checklistItem.findFirst({
      where: { id: itemId, ...tenantWhere(tenant) },
      select: checklistSelect,
    });
  },

  async remove(tenant, itemId) {
    const result = await prisma.checklistItem.deleteMany({
      where: {
        id: itemId,
        ...tenantWhere(tenant),
        card: visibleCardWhere(tenant),
      },
    });

    return result.count > 0;
  },

  async move(tenant, itemId, cardId, bounds) {
    if (bounds.beforeId !== null && bounds.beforeId === bounds.afterId) {
      throw new InvalidMoveBoundsError("inverted_bounds");
    }

    if (bounds.beforeId === itemId || bounds.afterId === itemId) {
      throw new InvalidMoveBoundsError("self_reference");
    }

    return prisma.$transaction(async (tx) => {
      const anchorIds = [bounds.beforeId, bounds.afterId].filter(
        (value): value is string => value !== null,
      );
      const anchors =
        anchorIds.length > 0
          ? await tx.checklistItem.findMany({
              where: {
                ...tenantWhere(tenant),
                cardId,
                id: { in: anchorIds },
              },
              select: { id: true, position: true },
            })
          : [];
      const anchorById = new Map(anchors.map((anchor) => [anchor.id, anchor]));

      if (anchors.length !== anchorIds.length) {
        throw new InvalidMoveBoundsError("anchor_not_found");
      }

      const lower =
        bounds.beforeId === null ? null : (anchorById.get(bounds.beforeId)?.position ?? null);
      const upper =
        bounds.afterId === null ? null : (anchorById.get(bounds.afterId)?.position ?? null);

      let position: string;

      if (lower === null && upper === null) {
        const last = await tx.checklistItem.findFirst({
          where: {
            ...tenantWhere(tenant),
            cardId,
            id: { not: itemId },
          },
          orderBy: { position: "desc" },
          select: { position: true },
        });

        position = last === null ? INITIAL_POSITION : positionBetween(last.position, null);
      } else {
        let resolvedLower = lower;
        let resolvedUpper = upper;

        if (resolvedUpper === null && resolvedLower !== null) {
          const next = await tx.checklistItem.findFirst({
            where: {
              ...tenantWhere(tenant),
              cardId,
              position: { gt: resolvedLower },
              id: { not: itemId },
            },
            orderBy: { position: "asc" },
            select: { position: true },
          });

          resolvedUpper = next?.position ?? null;
        }

        if (resolvedLower === null && resolvedUpper !== null) {
          const previous = await tx.checklistItem.findFirst({
            where: {
              ...tenantWhere(tenant),
              cardId,
              position: { lt: resolvedUpper },
              id: { not: itemId },
            },
            orderBy: { position: "desc" },
            select: { position: true },
          });

          resolvedLower = previous?.position ?? null;
        }

        if (resolvedLower !== null && resolvedUpper !== null && resolvedLower >= resolvedUpper) {
          throw new InvalidMoveBoundsError("inverted_bounds");
        }

        position = positionBetween(resolvedLower, resolvedUpper);
      }

      const item = await tx.checklistItem.findFirst({
        where: { id: itemId, ...tenantWhere(tenant), cardId },
        select: { id: true },
      });

      if (!item) {
        return null;
      }

      return tx.checklistItem.update({
        where: { id: itemId },
        data: { position },
        select: checklistSelect,
      });
    });
  },
};
