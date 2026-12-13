import { positionBetween, rebalancedPosition } from "./fractional-index.js";

import type { Prisma } from "@prisma/client";

export interface TenantScope {
  readonly organizationId: string;
}

/**
 * Serialises backlog rank allocation for a project. Card moves and sprint
 * carry-over can arrive concurrently, and two clients must not receive the same
 * rank.
 */
export async function lockProjectBacklog(
  tx: Prisma.TransactionClient,
  tenant: TenantScope,
  projectId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT id FROM "projects"
    WHERE id = ${projectId}::uuid
      AND organization_id = ${tenant.organizationId}::uuid
    FOR UPDATE
  `;
}

async function lastBacklogRank(
  tx: Prisma.TransactionClient,
  tenant: TenantScope,
  projectId: string,
): Promise<string | null> {
  const last = await tx.card.findFirst({
    where: {
      organizationId: tenant.organizationId,
      sprintId: null,
      parentCardId: null,
      deletedAt: null,
      backlogRank: { not: null },
      board: { projectId, deletedAt: null },
    },
    orderBy: { backlogRank: "desc" },
    select: { backlogRank: true },
  });

  return last?.backlogRank ?? null;
}

/**
 * Allocates ranks at the bottom of the project backlog. The caller must hold
 * the project lock for the duration of the transaction.
 */
export async function allocateBacklogRanks(
  tx: Prisma.TransactionClient,
  tenant: TenantScope,
  projectId: string,
  count: number,
): Promise<string[]> {
  if (count <= 0) {
    return [];
  }

  let lower = await lastBacklogRank(tx, tenant, projectId);
  const ranks: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const rank = positionBetween(lower, null);

    ranks.push(rank);
    lower = rank;
  }

  return ranks;
}

export async function rebalanceBacklog(
  tx: Prisma.TransactionClient,
  tenant: TenantScope,
  projectId: string,
): Promise<void> {
  const cards = await tx.card.findMany({
    where: {
      organizationId: tenant.organizationId,
      sprintId: null,
      parentCardId: null,
      deletedAt: null,
      board: { projectId, deletedAt: null },
    },
    orderBy: [{ backlogRank: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    select: { id: true },
  });

  for (const [index, card] of cards.entries()) {
    await tx.card.update({
      where: { id: card.id },
      data: { backlogRank: rebalancedPosition(index) },
    });
  }
}
