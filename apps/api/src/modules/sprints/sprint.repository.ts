import { allocateBacklogRanks, lockProjectBacklog } from "../../lib/backlog-rank.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { CardType, Prisma, SprintStatus } from "@prisma/client";

export interface SprintProjectRecord {
  id: string;
  name: string;
  archivedAt: Date | null;
}

export interface SprintRecord {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  startDate: Date | null;
  endDate: Date | null;
  status: SprintStatus;
  cardCount: number;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SprintCardRecord {
  id: string;
  boardId: string;
  listId: string;
  type: CardType;
  title: string;
  position: string;
  sprintId: string | null;
  backlogRank: string | null;
  dueDate: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SprintBoardListRecord {
  id: string;
  boardId: string;
  name: string;
  position: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SprintBoardRecord {
  sprint: SprintRecord;
  boards: { id: string; name: string }[];
  lists: SprintBoardListRecord[];
  cards: SprintCardRecord[];
}

export interface CreateSprintRecordInput {
  name: string;
  goal: string | null;
  startDate: Date | null;
  endDate: Date | null;
}

export interface UpdateSprintRecordInput {
  name?: string;
  goal?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
}

export interface CompleteSprintRecordInput {
  carryOver: "backlog" | "sprint";
  targetSprintId?: string;
  now: Date;
}

export interface CompleteSprintRecordResult {
  sprint: SprintRecord;
  carriedOver: number;
  targetSprintId: string | null;
}

export interface SprintServiceRepository {
  findProject(tenant: TenantContext, projectId: string): Promise<SprintProjectRecord | null>;
  list(tenant: TenantContext, projectId: string): Promise<SprintRecord[]>;
  findById(tenant: TenantContext, sprintId: string): Promise<SprintRecord | null>;
  findActive(tenant: TenantContext, projectId: string): Promise<SprintRecord | null>;
  create(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    input: CreateSprintRecordInput,
  ): Promise<SprintRecord>;
  update(
    tenant: TenantContext,
    sprintId: string,
    input: UpdateSprintRecordInput,
  ): Promise<SprintRecord | null>;
  deletePlanned(tenant: TenantContext, sprintId: string): Promise<boolean>;
  start(
    tenant: TenantContext,
    sprintId: string,
    input: { startDate: Date | null; endDate: Date | null },
    now: Date,
  ): Promise<SprintRecord | null>;
  complete(
    tenant: TenantContext,
    sprintId: string,
    input: CompleteSprintRecordInput,
  ): Promise<CompleteSprintRecordResult | null>;
  board(tenant: TenantContext, sprintId: string): Promise<SprintBoardRecord | null>;
}

const sprintSelect = {
  id: true,
  projectId: true,
  name: true,
  goal: true,
  startDate: true,
  endDate: true,
  status: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { cards: true } },
} satisfies Prisma.SprintSelect;

function mapSprint(sprint: {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  startDate: Date | null;
  endDate: Date | null;
  status: SprintStatus;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  _count: { cards: number };
}): SprintRecord {
  const { _count, ...record } = sprint;

  return { ...record, cardCount: _count.cards };
}

const sprintBoardCardSelect = {
  id: true,
  boardId: true,
  listId: true,
  type: true,
  title: true,
  position: true,
  sprintId: true,
  backlogRank: true,
  dueDate: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CardSelect;

function statusOrder(status: SprintStatus): number {
  if (status === "active") {
    return 0;
  }

  if (status === "planned") {
    return 1;
  }

  return 2;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

export { isUniqueViolation };

export const sprintServiceRepository: SprintServiceRepository = {
  findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: { id: true, name: true, archivedAt: true },
    });
  },

  async list(tenant, projectId) {
    const sprints = await prisma.sprint.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
      },
      select: sprintSelect,
    });

    return sprints.map(mapSprint).sort((left, right) => {
      const status = statusOrder(left.status) - statusOrder(right.status);

      if (status !== 0) {
        return status;
      }

      if (left.status === "planned") {
        const leftStart = left.startDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const rightStart = right.startDate?.getTime() ?? Number.MAX_SAFE_INTEGER;

        if (leftStart !== rightStart) {
          return leftStart - rightStart;
        }
      }

      return right.createdAt.getTime() - left.createdAt.getTime();
    });
  },

  async findById(tenant, sprintId) {
    const sprint = await prisma.sprint.findFirst({
      where: {
        id: sprintId,
        ...tenantWhere(tenant),
        project: { deletedAt: null },
      },
      select: sprintSelect,
    });

    return sprint ? mapSprint(sprint) : null;
  },

  async findActive(tenant, projectId) {
    const sprint = await prisma.sprint.findFirst({
      where: {
        ...tenantWhere(tenant),
        projectId,
        status: "active",
      },
      select: sprintSelect,
    });

    return sprint ? mapSprint(sprint) : null;
  },

  async create(tenant, projectId, userId, input) {
    const sprint = await prisma.sprint.create({
      data: {
        ...tenantWhere(tenant),
        projectId,
        name: input.name,
        goal: input.goal,
        startDate: input.startDate,
        endDate: input.endDate,
        createdById: userId,
      },
      select: sprintSelect,
    });

    return mapSprint(sprint);
  },

  async update(tenant, sprintId, input) {
    const result = await prisma.sprint.updateMany({
      where: {
        id: sprintId,
        ...tenantWhere(tenant),
        status: { not: "completed" },
        project: { deletedAt: null },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.goal !== undefined ? { goal: input.goal } : {}),
        ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
        ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return this.findById(tenant, sprintId);
  },

  async deletePlanned(tenant, sprintId) {
    return prisma.$transaction(async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: {
          id: sprintId,
          ...tenantWhere(tenant),
          status: "planned",
          project: { deletedAt: null },
        },
        select: { id: true, projectId: true },
      });

      if (!sprint) {
        return false;
      }

      await lockProjectBacklog(tx, tenant, sprint.projectId);

      const cards = await tx.card.findMany({
        where: {
          ...tenantWhere(tenant),
          sprintId,
          parentCardId: null,
          deletedAt: null,
        },
        orderBy: [{ listId: "asc" }, { position: "asc" }],
        select: { id: true },
      });
      const ranks = await allocateBacklogRanks(tx, tenant, sprint.projectId, cards.length);

      for (const [index, card] of cards.entries()) {
        await tx.card.update({
          where: { id: card.id },
          data: { sprintId: null, backlogRank: ranks[index] ?? null },
        });
      }

      const removed = await tx.sprint.deleteMany({
        where: {
          id: sprintId,
          ...tenantWhere(tenant),
          status: "planned",
        },
      });

      return removed.count > 0;
    });
  },

  async start(tenant, sprintId, input, now) {
    try {
      return await prisma.$transaction(async (tx) => {
        const sprint = await tx.sprint.findFirst({
          where: {
            id: sprintId,
            ...tenantWhere(tenant),
            status: "planned",
            project: { deletedAt: null },
          },
          select: { id: true, startDate: true, endDate: true, projectId: true },
        });

        if (!sprint) {
          return null;
        }

        await lockProjectBacklog(tx, tenant, sprint.projectId);

        const startDate = input.startDate ?? sprint.startDate ?? now;
        const endDate = input.endDate ?? sprint.endDate;

        const updated = await tx.sprint.update({
          where: { id: sprintId },
          data: {
            status: "active",
            startDate,
            ...(endDate !== null ? { endDate } : {}),
          },
          select: sprintSelect,
        });

        return mapSprint(updated);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null;
      }

      throw error;
    }
  },

  async complete(tenant, sprintId, input) {
    return prisma.$transaction(async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: {
          id: sprintId,
          ...tenantWhere(tenant),
          status: "active",
          project: { deletedAt: null },
        },
        select: {
          id: true,
          projectId: true,
          startDate: true,
          endDate: true,
        },
      });

      if (!sprint) {
        return null;
      }

      const incomplete = await tx.card.findMany({
        where: {
          ...tenantWhere(tenant),
          sprintId,
          completedAt: null,
          parentCardId: null,
          deletedAt: null,
        },
        orderBy: [{ listId: "asc" }, { position: "asc" }],
        select: { id: true },
      });

      if (input.carryOver === "sprint") {
        const target = await tx.sprint.findFirst({
          where: {
            ...tenantWhere(tenant),
            id: { equals: input.targetSprintId, not: sprintId },
            projectId: sprint.projectId,
            status: { in: ["planned", "active"] },
          },
          select: { id: true },
        });

        if (!target) {
          return null;
        }

        if (incomplete.length > 0) {
          await tx.card.updateMany({
            where: {
              id: { in: incomplete.map((card) => card.id) },
              ...tenantWhere(tenant),
            },
            data: { sprintId: target.id, backlogRank: null },
          });
        }
      } else if (incomplete.length > 0) {
        await lockProjectBacklog(tx, tenant, sprint.projectId);

        const ranks = await allocateBacklogRanks(tx, tenant, sprint.projectId, incomplete.length);

        for (const [index, card] of incomplete.entries()) {
          await tx.card.update({
            where: { id: card.id },
            data: { sprintId: null, backlogRank: ranks[index] ?? null },
          });
        }
      }

      const endDate = sprint.endDate ?? input.now;
      const completed = await tx.sprint.update({
        where: { id: sprintId },
        data: {
          status: "completed",
          endDate:
            sprint.startDate !== null && endDate.getTime() < sprint.startDate.getTime()
              ? sprint.startDate
              : endDate,
        },
        select: sprintSelect,
      });

      return {
        sprint: mapSprint(completed),
        carriedOver: incomplete.length,
        targetSprintId: input.carryOver === "sprint" ? (input.targetSprintId ?? null) : null,
      };
    });
  },

  async board(tenant, sprintId) {
    const sprint = await this.findById(tenant, sprintId);

    if (!sprint) {
      return null;
    }

    const [boards, lists, cards] = await Promise.all([
      prisma.board.findMany({
        where: {
          ...tenantWhere(tenant),
          projectId: sprint.projectId,
          archivedAt: null,
          deletedAt: null,
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      }),
      prisma.list.findMany({
        where: {
          ...tenantWhere(tenant),
          archivedAt: null,
          board: {
            projectId: sprint.projectId,
            archivedAt: null,
            deletedAt: null,
          },
        },
        orderBy: [{ boardId: "asc" }, { position: "asc" }],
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
        where: {
          ...tenantWhere(tenant),
          sprintId,
          parentCardId: null,
          deletedAt: null,
          list: {
            archivedAt: null,
            board: { archivedAt: null, deletedAt: null },
          },
        },
        orderBy: [{ listId: "asc" }, { position: "asc" }],
        select: sprintBoardCardSelect,
      }),
    ]);

    return { sprint, boards, lists, cards };
  },
};
