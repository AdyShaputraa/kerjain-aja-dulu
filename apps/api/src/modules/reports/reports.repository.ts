import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { CardType, Prisma, SprintStatus } from "@prisma/client";

export interface ReportProjectRecord {
  id: string;
  name: string;
  archivedAt: Date | null;
}

export interface ReportRange {
  from?: string | null | undefined;
  to?: string | null | undefined;
}

export interface ReportTotalsRecord {
  cards: number;
  completed: number;
  overdue: number;
  unassigned: number;
}

export interface ReportListBucketRecord {
  listId: string;
  name: string;
  boardId: string;
  count: number;
  completed: number;
}

export interface ReportTypeBucketRecord {
  type: CardType;
  count: number;
}

export interface ReportAssigneeBucketRecord {
  userId: string;
  name: string | null;
  email: string;
  count: number;
  completed: number;
}

export interface ReportSummaryRecord {
  totals: ReportTotalsRecord;
  byList: ReportListBucketRecord[];
  byType: ReportTypeBucketRecord[];
  byAssignee: ReportAssigneeBucketRecord[];
}

export interface ReportWorkloadMemberRecord {
  userId: string;
  name: string | null;
  email: string;
  assigned: number;
  completed: number;
  overdue: number;
  byType: Record<CardType, number>;
}

export interface ReportWorkloadRecord {
  members: ReportWorkloadMemberRecord[];
  unassigned: number;
}

export interface SprintSnapshotRecord {
  snapshotDate: Date;
  remainingPoints: number;
  completedCards: number;
  totalCards: number;
}

export interface BurndownSprintRecord {
  id: string;
  projectId: string;
  name: string;
  status: SprintStatus;
  startDate: Date | null;
  endDate: Date | null;
}

export interface BurndownRecord {
  sprint: BurndownSprintRecord;
  snapshots: SprintSnapshotRecord[];
  current: { total: number; completed: number };
}

export interface ThroughputSprintRecord {
  sprintId: string;
  name: string;
  startDate: Date | null;
  endDate: Date | null;
  completedCards: number;
  totalCards: number;
}

export interface ActiveSprintRecord {
  id: string;
  organizationId: string;
  timezone: string;
}

export interface ReportsServiceRepository {
  findProject(tenant: TenantContext, projectId: string): Promise<ReportProjectRecord | null>;
  summary(
    tenant: TenantContext,
    projectId: string,
    range: ReportRange,
    now: Date,
  ): Promise<ReportSummaryRecord>;
  workload(
    tenant: TenantContext,
    projectId: string,
    range: ReportRange,
    now: Date,
  ): Promise<ReportWorkloadRecord>;
  burndown(tenant: TenantContext, sprintId: string): Promise<BurndownRecord | null>;
  throughput(tenant: TenantContext, projectId: string): Promise<ThroughputSprintRecord[]>;
  listActiveSprints(): Promise<ActiveSprintRecord[]>;
  snapshotSprint(
    tenant: TenantContext,
    sprintId: string,
    snapshotDate: string,
  ): Promise<SprintSnapshotRecord | null>;
}

function rangeFilter(range: ReportRange): Prisma.DateTimeFilter | undefined {
  if (!range.from && !range.to) {
    return undefined;
  }

  return {
    ...(range.from ? { gte: new Date(`${range.from}T00:00:00.000Z`) } : {}),
    ...(range.to ? { lte: new Date(`${range.to}T23:59:59.999Z`) } : {}),
  };
}

function cardWhere(
  tenant: TenantContext,
  projectId: string,
  range: ReportRange,
): Prisma.CardWhereInput {
  const createdAt = rangeFilter(range);

  return {
    ...tenantWhere(tenant),
    parentCardId: null,
    deletedAt: null,
    board: { projectId, deletedAt: null },
    ...(createdAt ? { createdAt } : {}),
  };
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export const reportsServiceRepository: ReportsServiceRepository = {
  findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: { id: projectId, ...tenantWhere(tenant), deletedAt: null },
      select: { id: true, name: true, archivedAt: true },
    });
  },

  async summary(tenant, projectId, range, now) {
    const where = cardWhere(tenant, projectId, range);
    const [
      cards,
      completed,
      overdue,
      unassigned,
      listGroups,
      typeGroups,
      assignedGroups,
      completedGroups,
    ] = await Promise.all([
      prisma.card.count({ where }),
      prisma.card.count({ where: { ...where, completedAt: { not: null } } }),
      prisma.card.count({
        where: { ...where, completedAt: null, dueDate: { lt: now } },
      }),
      prisma.card.count({ where: { ...where, assignees: { none: {} } } }),
      prisma.card.groupBy({
        by: ["listId"],
        where,
        _count: { _all: true },
      }),
      prisma.card.groupBy({
        by: ["type"],
        where,
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: { ...tenantWhere(tenant), card: where },
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: {
          ...tenantWhere(tenant),
          card: { ...where, completedAt: { not: null } },
        },
        _count: { _all: true },
      }),
    ]);

    const listIds = listGroups.map((group) => group.listId);
    const userIds = assignedGroups.map((group) => group.userId);
    const [lists, users, completedListGroups] = await Promise.all([
      listIds.length > 0
        ? prisma.list.findMany({
            where: { id: { in: listIds }, ...tenantWhere(tenant) },
            select: { id: true, name: true, boardId: true },
          })
        : Promise.resolve([]),
      userIds.length > 0
        ? prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true, email: true },
          })
        : Promise.resolve([]),
      listIds.length > 0
        ? prisma.card.groupBy({
            by: ["listId"],
            where: { ...where, completedAt: { not: null } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);
    const listById = new Map(lists.map((list) => [list.id, list]));
    const userById = new Map(users.map((user) => [user.id, user]));
    const completedByList = new Map(
      completedListGroups.map((group) => [group.listId, group._count._all]),
    );
    const completedByUser = new Map(
      completedGroups.map((group) => [group.userId, group._count._all]),
    );

    return {
      totals: { cards, completed, overdue, unassigned },
      byList: listGroups
        .map((group) => {
          const list = listById.get(group.listId);

          return {
            listId: group.listId,
            name: list?.name ?? "Unknown list",
            boardId: list?.boardId ?? "",
            count: group._count._all,
            completed: completedByList.get(group.listId) ?? 0,
          };
        })
        .sort((left, right) => right.count - left.count),
      byType: typeGroups.map((group) => ({ type: group.type, count: group._count._all })),
      byAssignee: assignedGroups
        .map((group) => {
          const user = userById.get(group.userId);

          return {
            userId: group.userId,
            name: user?.name ?? null,
            email: user?.email ?? "",
            count: group._count._all,
            completed: completedByUser.get(group.userId) ?? 0,
          };
        })
        .sort((left, right) => right.count - left.count),
    };
  },

  async workload(tenant, projectId, range, now) {
    const where = cardWhere(tenant, projectId, range);
    const [
      assignedGroups,
      completedGroups,
      overdueGroups,
      taskGroups,
      bugGroups,
      storyGroups,
      unassigned,
    ] = await Promise.all([
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: { ...tenantWhere(tenant), card: where },
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: {
          ...tenantWhere(tenant),
          card: { ...where, completedAt: { not: null } },
        },
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: {
          ...tenantWhere(tenant),
          card: { ...where, completedAt: null, dueDate: { lt: now } },
        },
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: { ...tenantWhere(tenant), card: { ...where, type: "task" } },
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: { ...tenantWhere(tenant), card: { ...where, type: "bug" } },
        _count: { _all: true },
      }),
      prisma.cardAssignee.groupBy({
        by: ["userId"],
        where: { ...tenantWhere(tenant), card: { ...where, type: "story" } },
        _count: { _all: true },
      }),
      prisma.card.count({ where: { ...where, assignees: { none: {} } } }),
    ]);
    const userIds = assignedGroups.map((group) => group.userId);
    const users =
      userIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true, email: true },
          })
        : [];
    const userById = new Map(users.map((user) => [user.id, user]));
    const completedByUser = new Map(
      completedGroups.map((group) => [group.userId, group._count._all]),
    );
    const overdueByUser = new Map(overdueGroups.map((group) => [group.userId, group._count._all]));
    const typeCount = (groups: typeof taskGroups) =>
      new Map(groups.map((group) => [group.userId, group._count._all]));

    return {
      members: assignedGroups
        .map((group) => {
          const user = userById.get(group.userId);

          return {
            userId: group.userId,
            name: user?.name ?? null,
            email: user?.email ?? "",
            assigned: group._count._all,
            completed: completedByUser.get(group.userId) ?? 0,
            overdue: overdueByUser.get(group.userId) ?? 0,
            byType: {
              task: typeCount(taskGroups).get(group.userId) ?? 0,
              bug: typeCount(bugGroups).get(group.userId) ?? 0,
              story: typeCount(storyGroups).get(group.userId) ?? 0,
            },
          };
        })
        .sort((left, right) => right.assigned - left.assigned),
      unassigned,
    };
  },

  async burndown(tenant, sprintId) {
    const sprint = await prisma.sprint.findFirst({
      where: { id: sprintId, ...tenantWhere(tenant), project: { deletedAt: null } },
      select: {
        id: true,
        projectId: true,
        name: true,
        status: true,
        startDate: true,
        endDate: true,
      },
    });

    if (!sprint) {
      return null;
    }

    const [snapshots, total, completed] = await Promise.all([
      prisma.sprintSnapshot.findMany({
        where: { sprintId, ...tenantWhere(tenant) },
        orderBy: { snapshotDate: "asc" },
        select: {
          snapshotDate: true,
          remainingPoints: true,
          completedCards: true,
          totalCards: true,
        },
      }),
      prisma.card.count({
        where: {
          sprintId,
          ...tenantWhere(tenant),
          parentCardId: null,
          deletedAt: null,
        },
      }),
      prisma.card.count({
        where: {
          sprintId,
          ...tenantWhere(tenant),
          parentCardId: null,
          deletedAt: null,
          completedAt: { not: null },
        },
      }),
    ]);

    return { sprint, snapshots, current: { total, completed } };
  },

  async throughput(tenant, projectId) {
    const sprints = await prisma.sprint.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
        status: "completed",
        project: { deletedAt: null },
      },
      orderBy: [{ endDate: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, startDate: true, endDate: true },
    });

    if (sprints.length === 0) {
      return [];
    }

    const cards = await prisma.card.findMany({
      where: {
        ...tenantWhere(tenant),
        sprintId: { in: sprints.map((sprint) => sprint.id) },
        parentCardId: null,
        deletedAt: null,
      },
      select: { sprintId: true, completedAt: true },
    });
    const counts = new Map<string, { total: number; completed: number }>();

    for (const card of cards) {
      if (card.sprintId === null) {
        continue;
      }

      const current = counts.get(card.sprintId) ?? { total: 0, completed: 0 };

      current.total += 1;

      if (card.completedAt !== null) {
        current.completed += 1;
      }

      counts.set(card.sprintId, current);
    }

    return sprints.map((sprint) => ({
      sprintId: sprint.id,
      name: sprint.name,
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      completedCards: counts.get(sprint.id)?.completed ?? 0,
      totalCards: counts.get(sprint.id)?.total ?? 0,
    }));
  },

  listActiveSprints() {
    return prisma.sprint
      .findMany({
        where: { status: "active", project: { deletedAt: null } },
        select: {
          id: true,
          organizationId: true,
          organization: { select: { timezone: true } },
        },
      })
      .then((sprints) =>
        sprints.map((sprint) => ({
          id: sprint.id,
          organizationId: sprint.organizationId,
          timezone: sprint.organization.timezone,
        })),
      );
  },

  async snapshotSprint(tenant, sprintId, snapshotDate) {
    return prisma.$transaction(async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, ...tenantWhere(tenant), project: { deletedAt: null } },
        select: { id: true },
      });

      if (!sprint) {
        return null;
      }

      const [total, completed] = await Promise.all([
        tx.card.count({
          where: { sprintId, ...tenantWhere(tenant), parentCardId: null, deletedAt: null },
        }),
        tx.card.count({
          where: {
            sprintId,
            ...tenantWhere(tenant),
            parentCardId: null,
            deletedAt: null,
            completedAt: { not: null },
          },
        }),
      ]);
      const date = new Date(`${dayKey(new Date(`${snapshotDate}T00:00:00.000Z`))}T00:00:00.000Z`);
      const snapshot = await tx.sprintSnapshot.upsert({
        where: { sprintId_snapshotDate: { sprintId, snapshotDate: date } },
        create: {
          ...tenantWhere(tenant),
          sprintId,
          snapshotDate: date,
          remainingPoints: Math.max(total - completed, 0),
          completedCards: completed,
          totalCards: total,
        },
        update: {
          remainingPoints: Math.max(total - completed, 0),
          completedCards: completed,
          totalCards: total,
        },
        select: {
          snapshotDate: true,
          remainingPoints: true,
          completedCards: true,
          totalCards: true,
        },
      });

      return snapshot;
    });
  },
};
