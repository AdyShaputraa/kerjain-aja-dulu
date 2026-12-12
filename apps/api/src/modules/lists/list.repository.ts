import {
  PositionExhaustedError,
  positionBetween,
  rebalancedPosition,
} from "../../lib/fractional-index.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface ListRecord {
  id: string;
  boardId: string;
  name: string;
  position: string;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListWithBoardRecord extends ListRecord {
  projectId: string;
}

export interface ListBoardRecord {
  id: string;
  projectId: string;
}

export interface CreateListRecordInput {
  name: string;
}

export interface UpdateListRecordInput {
  name: string;
}

export interface ListMoveBounds {
  beforeId: string | null;
  afterId: string | null;
}

export interface ListServiceRepository {
  findBoard(tenant: TenantContext, boardId: string): Promise<ListBoardRecord | null>;
  list(tenant: TenantContext, boardId: string): Promise<ListRecord[]>;
  findById(tenant: TenantContext, listId: string): Promise<ListWithBoardRecord | null>;
  create(tenant: TenantContext, boardId: string, input: CreateListRecordInput): Promise<ListRecord>;
  update(
    tenant: TenantContext,
    listId: string,
    input: UpdateListRecordInput,
  ): Promise<ListRecord | null>;
  archive(tenant: TenantContext, listId: string, archivedAt: Date): Promise<boolean>;
  move(
    tenant: TenantContext,
    listId: string,
    boardId: string,
    bounds: ListMoveBounds,
  ): Promise<ListRecord | null>;
}

const listSelect = {
  id: true,
  boardId: true,
  name: true,
  position: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ListSelect;

function activeListWhere(tenant: TenantContext, boardId: string): Prisma.ListWhereInput {
  return {
    ...tenantWhere(tenant),
    boardId,
    archivedAt: null,
  };
}

async function findList(
  tenant: TenantContext,
  listId: string,
): Promise<ListWithBoardRecord | null> {
  const list = await prisma.list.findFirst({
    where: {
      id: listId,
      ...tenantWhere(tenant),
      board: { deletedAt: null },
    },
    select: {
      ...listSelect,
      board: { select: { projectId: true } },
    },
  });

  if (!list) {
    return null;
  }

  const { board, ...record } = list;

  return { ...record, projectId: board.projectId };
}

async function resolveBounds(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  boardId: string,
  bounds: ListMoveBounds,
  excludeId: string | undefined,
): Promise<{ lower: string | null; upper: string | null }> {
  if (bounds.beforeId !== null && bounds.beforeId === bounds.afterId) {
    throw new InvalidMoveBoundsError("inverted_bounds");
  }

  if (
    (bounds.beforeId !== null && bounds.beforeId === excludeId) ||
    (bounds.afterId !== null && bounds.afterId === excludeId)
  ) {
    throw new InvalidMoveBoundsError("self_reference");
  }

  const anchorIds = [bounds.beforeId, bounds.afterId].filter(
    (value): value is string => value !== null,
  );
  const anchors =
    anchorIds.length > 0
      ? await tx.list.findMany({
          where: {
            ...tenantWhere(tenant),
            id: { in: anchorIds },
          },
          select: { id: true, boardId: true, position: true, archivedAt: true },
        })
      : [];
  const anchorById = new Map(anchors.map((anchor) => [anchor.id, anchor]));

  if (anchors.length !== anchorIds.length) {
    throw new InvalidMoveBoundsError("anchor_not_found");
  }

  for (const anchor of anchors) {
    if (anchor.boardId !== boardId || anchor.archivedAt !== null) {
      throw new InvalidMoveBoundsError("anchor_in_other_collection");
    }
  }

  let lower = bounds.beforeId === null ? null : (anchorById.get(bounds.beforeId)?.position ?? null);
  let upper = bounds.afterId === null ? null : (anchorById.get(bounds.afterId)?.position ?? null);

  if (bounds.beforeId !== null && bounds.afterId === null && lower !== null) {
    const next = await tx.list.findFirst({
      where: {
        ...activeListWhere(tenant, boardId),
        position: { gt: lower },
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      orderBy: { position: "asc" },
      select: { position: true },
    });
    upper = next?.position ?? null;
  }

  if (bounds.afterId !== null && bounds.beforeId === null && upper !== null) {
    const previous = await tx.list.findFirst({
      where: {
        ...activeListWhere(tenant, boardId),
        position: { lt: upper },
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    lower = previous?.position ?? null;
  }

  if (bounds.beforeId === null && bounds.afterId === null) {
    const last = await tx.list.findFirst({
      where: {
        ...activeListWhere(tenant, boardId),
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    lower = last?.position ?? null;
  }

  if (lower !== null && upper !== null && lower >= upper) {
    throw new InvalidMoveBoundsError("inverted_bounds");
  }

  return { lower, upper };
}

async function findFreePosition(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  boardId: string,
  bounds: { lower: string | null; upper: string | null },
  excludeId: string | undefined,
): Promise<string> {
  let { lower } = bounds;
  const { upper } = bounds;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = positionBetween(lower, upper);
    const conflict = await tx.list.findFirst({
      where: {
        ...tenantWhere(tenant),
        boardId,
        position: candidate,
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      select: { id: true },
    });

    if (!conflict) {
      return candidate;
    }

    lower = candidate;
  }

  throw new PositionExhaustedError();
}

async function rebalanceLists(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  boardId: string,
): Promise<void> {
  const lists = await tx.list.findMany({
    where: activeListWhere(tenant, boardId),
    orderBy: { position: "asc" },
    select: { id: true },
  });

  for (const list of lists) {
    await tx.list.update({
      where: { id: list.id },
      data: { position: `tmp:${list.id}` },
    });
  }

  for (const [index, list] of lists.entries()) {
    await tx.list.update({
      where: { id: list.id },
      data: { position: rebalancedPosition(index) },
    });
  }
}

async function allocateListPosition(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  boardId: string,
  bounds: ListMoveBounds,
  excludeId: string | undefined,
): Promise<string> {
  const resolved = await resolveBounds(tx, tenant, boardId, bounds, excludeId);

  try {
    return await findFreePosition(tx, tenant, boardId, resolved, excludeId);
  } catch (error) {
    if (!(error instanceof PositionExhaustedError)) {
      throw error;
    }

    await rebalanceLists(tx, tenant, boardId);
    const rebalanced = await resolveBounds(tx, tenant, boardId, bounds, excludeId);

    return findFreePosition(tx, tenant, boardId, rebalanced, excludeId);
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

async function withPositionRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      lastError = error;
    }
  }

  throw lastError;
}

export const listServiceRepository: ListServiceRepository = {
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

  async list(tenant, boardId) {
    return prisma.list.findMany({
      where: activeListWhere(tenant, boardId),
      orderBy: { position: "asc" },
      select: listSelect,
    });
  },

  findById(tenant, listId) {
    return findList(tenant, listId);
  },

  async create(tenant, boardId, input) {
    return withPositionRetry(() =>
      prisma.$transaction(async (tx) => {
        const position = await allocateListPosition(
          tx,
          tenant,
          boardId,
          { beforeId: null, afterId: null },
          undefined,
        );

        return tx.list.create({
          data: {
            ...tenantWhere(tenant),
            boardId,
            name: input.name,
            position,
          },
          select: listSelect,
        });
      }),
    );
  },

  async update(tenant, listId, input) {
    const result = await prisma.list.updateMany({
      where: {
        id: listId,
        ...tenantWhere(tenant),
        archivedAt: null,
        board: { deletedAt: null },
      },
      data: { name: input.name },
    });

    if (result.count === 0) {
      return null;
    }

    const list = await findList(tenant, listId);

    return list === null ? null : { ...list };
  },

  async archive(tenant, listId, archivedAt) {
    const result = await prisma.list.updateMany({
      where: {
        id: listId,
        ...tenantWhere(tenant),
        archivedAt: null,
        board: { deletedAt: null },
      },
      data: {
        archivedAt,
        position: listId,
      },
    });

    return result.count > 0;
  },

  async move(tenant, listId, boardId, bounds) {
    return withPositionRetry(() =>
      prisma.$transaction(async (tx) => {
        const current = await tx.list.findFirst({
          where: {
            id: listId,
            ...tenantWhere(tenant),
            boardId,
            archivedAt: null,
            board: { deletedAt: null },
          },
          select: { id: true },
        });

        if (!current) {
          return null;
        }

        const position = await allocateListPosition(tx, tenant, boardId, bounds, listId);

        return tx.list.update({
          where: { id: listId },
          data: { position },
          select: listSelect,
        });
      }),
    );
  },
};
