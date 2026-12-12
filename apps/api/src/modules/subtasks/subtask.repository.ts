import { INITIAL_POSITION, positionBetween } from "../../lib/fractional-index.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface SubtaskAssigneeRecord {
  userId: string;
  name: string | null;
  email: string;
  createdAt: Date;
}

export interface SubtaskRecord {
  id: string;
  title: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assignees: SubtaskAssigneeRecord[];
}

export interface SubtaskParentRecord {
  id: string;
  boardId: string;
  listId: string;
  projectId: string;
  parentCardId: string | null;
  isSubtask: boolean;
  listArchivedAt: Date | null;
}

export interface SubtaskWithParentRecord extends SubtaskRecord {
  boardId: string;
  parentCardId: string | null;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface SubtaskMemberRecord {
  userId: string;
}

export interface UpdateSubtaskRecordInput {
  title?: string;
  completedAt?: Date | null;
  assigneeId?: string | null;
}

export interface SubtaskServiceRepository {
  findCard(tenant: TenantContext, cardId: string): Promise<SubtaskParentRecord | null>;
  list(tenant: TenantContext, cardId: string): Promise<SubtaskRecord[]>;
  findSubtask(tenant: TenantContext, subtaskId: string): Promise<SubtaskWithParentRecord | null>;
  findActiveMember(tenant: TenantContext, userId: string): Promise<SubtaskMemberRecord | null>;
  create(
    tenant: TenantContext,
    parent: SubtaskParentRecord,
    title: string,
    assigneeId: string | null,
  ): Promise<SubtaskRecord>;
  update(
    tenant: TenantContext,
    subtaskId: string,
    input: UpdateSubtaskRecordInput,
  ): Promise<SubtaskRecord | null>;
  remove(tenant: TenantContext, subtaskId: string, deletedAt: Date): Promise<boolean>;
}

const subtaskSelect = {
  id: true,
  title: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  assignees: {
    orderBy: { createdAt: "asc" },
    select: {
      userId: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
    },
  },
} satisfies Prisma.CardSelect;

function visibleCardWhere(tenant: TenantContext): Prisma.CardWhereInput {
  return {
    ...tenantWhere(tenant),
    deletedAt: null,
    list: { board: { deletedAt: null } },
  };
}

function mapAssignee(assignee: {
  userId: string;
  createdAt: Date;
  user: { name: string | null; email: string };
}): SubtaskAssigneeRecord {
  return {
    userId: assignee.userId,
    createdAt: assignee.createdAt,
    name: assignee.user.name,
    email: assignee.user.email,
  };
}

async function findSubtaskRecord(
  tenant: TenantContext,
  subtaskId: string,
): Promise<SubtaskWithParentRecord | null> {
  const subtask = await prisma.card.findFirst({
    where: {
      id: subtaskId,
      ...visibleCardWhere(tenant),
      isSubtask: true,
    },
    select: {
      ...subtaskSelect,
      boardId: true,
      parentCardId: true,
      list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
    },
  });

  if (!subtask) {
    return null;
  }

  const { list, assignees, ...record } = subtask;

  return {
    ...record,
    projectId: list.board.projectId,
    listArchivedAt: list.archivedAt,
    assignees: assignees.map(mapAssignee),
  };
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

export const subtaskServiceRepository: SubtaskServiceRepository = {
  async findCard(tenant, cardId) {
    const card = await prisma.card.findFirst({
      where: { id: cardId, ...visibleCardWhere(tenant) },
      select: {
        id: true,
        boardId: true,
        listId: true,
        parentCardId: true,
        isSubtask: true,
        list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
      },
    });

    if (!card) {
      return null;
    }

    return {
      id: card.id,
      boardId: card.boardId,
      listId: card.listId,
      projectId: card.list.board.projectId,
      parentCardId: card.parentCardId,
      isSubtask: card.isSubtask,
      listArchivedAt: card.list.archivedAt,
    };
  },

  list(tenant, cardId) {
    return prisma.card
      .findMany({
        where: {
          ...visibleCardWhere(tenant),
          parentCardId: cardId,
        },
        orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
        select: subtaskSelect,
      })
      .then((subtasks) =>
        subtasks.map((subtask) => ({
          id: subtask.id,
          title: subtask.title,
          completedAt: subtask.completedAt,
          createdAt: subtask.createdAt,
          updatedAt: subtask.updatedAt,
          assignees: subtask.assignees.map(mapAssignee),
        })),
      );
  },

  findSubtask(tenant, subtaskId) {
    return findSubtaskRecord(tenant, subtaskId);
  },

  async findActiveMember(tenant, userId) {
    return prisma.membership.findFirst({
      where: {
        ...tenantWhere(tenant),
        userId,
        status: "active",
        user: { deletedAt: null },
      },
      select: { userId: true },
    });
  },

  async create(tenant, parent, title, assigneeId) {
    return withPositionRetry(() =>
      prisma.$transaction(async (tx) => {
        const cardId = crypto.randomUUID();
        const last = await tx.card.findFirst({
          where: {
            ...tenantWhere(tenant),
            listId: parent.listId,
          },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        const position = last === null ? INITIAL_POSITION : positionBetween(last.position, null);

        const subtask = await tx.card.create({
          data: {
            id: cardId,
            ...tenantWhere(tenant),
            boardId: parent.boardId,
            listId: parent.listId,
            parentCardId: parent.id,
            isSubtask: true,
            title,
            position,
          },
          select: { id: true, title: true, completedAt: true, createdAt: true, updatedAt: true },
        });

        if (assigneeId !== null) {
          await tx.cardAssignee.create({
            data: {
              cardId,
              userId: assigneeId,
              organizationId: tenant.organizationId,
            },
          });
        }

        const assignees =
          assigneeId === null
            ? []
            : await tx.cardAssignee.findMany({
                where: { cardId },
                orderBy: { createdAt: "asc" },
                select: {
                  userId: true,
                  createdAt: true,
                  user: { select: { name: true, email: true } },
                },
              });

        return {
          id: subtask.id,
          title: subtask.title,
          completedAt: subtask.completedAt,
          createdAt: subtask.createdAt,
          updatedAt: subtask.updatedAt,
          assignees: assignees.map(mapAssignee),
        };
      }),
    );
  },

  async update(tenant, subtaskId, input) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.card.updateMany({
        where: {
          id: subtaskId,
          ...tenantWhere(tenant),
          isSubtask: true,
          deletedAt: null,
        },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.completedAt !== undefined ? { completedAt: input.completedAt } : {}),
        },
      });

      if (result.count === 0) {
        return null;
      }

      if (input.assigneeId !== undefined) {
        await tx.cardAssignee.deleteMany({ where: { cardId: subtaskId } });

        if (input.assigneeId !== null) {
          await tx.cardAssignee.create({
            data: {
              cardId: subtaskId,
              userId: input.assigneeId,
              organizationId: tenant.organizationId,
            },
          });
        }
      }

      const subtask = await tx.card.findFirst({
        where: { id: subtaskId, ...tenantWhere(tenant) },
        select: subtaskSelect,
      });

      if (!subtask) {
        return null;
      }

      return {
        id: subtask.id,
        title: subtask.title,
        completedAt: subtask.completedAt,
        createdAt: subtask.createdAt,
        updatedAt: subtask.updatedAt,
        assignees: subtask.assignees.map(mapAssignee),
      };
    });
  },

  async remove(tenant, subtaskId, deletedAt) {
    const result = await prisma.card.updateMany({
      where: {
        id: subtaskId,
        ...tenantWhere(tenant),
        isSubtask: true,
        deletedAt: null,
      },
      data: { deletedAt, position: subtaskId },
    });

    return result.count > 0;
  },
};
