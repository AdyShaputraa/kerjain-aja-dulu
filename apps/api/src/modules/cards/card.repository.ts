import { allocateBacklogRanks, lockProjectBacklog } from "../../lib/backlog-rank.js";
import {
  PositionExhaustedError,
  positionBetween,
  rebalancedPosition,
} from "../../lib/fractional-index.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { CardType, CustomFieldType, Prisma } from "@prisma/client";

export interface CardRecord {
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
}

export interface CardAssigneeRecord {
  userId: string;
  name: string | null;
  email: string;
  createdAt: Date;
}

export interface CardLabelRecord {
  id: string;
  boardId: string;
  name: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CardChecklistItemRecord {
  id: string;
  cardId: string;
  content: string;
  position: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CardSubtaskRecord {
  id: string;
  title: string;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assignees: CardAssigneeRecord[];
}

export interface CardCustomFieldRecord {
  id: string;
  key: string;
  name: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  value: string | number | null;
}

export interface CardDetailRecord extends CardWithListRecord {
  labels: CardLabelRecord[];
  assignees: CardAssigneeRecord[];
  checklistItems: CardChecklistItemRecord[];
  subtasks: CardSubtaskRecord[];
  customFields: CardCustomFieldRecord[];
}

export interface CardMemberRecord {
  userId: string;
}

export interface CardListRecord {
  id: string;
  boardId: string;
  projectId: string;
  archivedAt: Date | null;
}

export interface CardWithListRecord extends CardRecord {
  projectId: string;
  listArchivedAt: Date | null;
}

export interface CreateCardRecordInput {
  title: string;
  description: string | null;
  type: CardType;
  dueDate: Date | null;
}

export interface UpdateCardRecordInput {
  title?: string;
  description?: string | null;
  type?: CardType;
  dueDate?: Date | null;
}

export interface CardMoveBounds {
  beforeId: string | null;
  afterId: string | null;
}

export interface CardServiceRepository {
  findList(tenant: TenantContext, listId: string): Promise<CardListRecord | null>;
  list(tenant: TenantContext, listId: string): Promise<CardRecord[]>;
  findById(tenant: TenantContext, cardId: string): Promise<CardWithListRecord | null>;
  findDetail(tenant: TenantContext, cardId: string): Promise<CardDetailRecord | null>;
  findActiveMember(tenant: TenantContext, userId: string): Promise<CardMemberRecord | null>;
  setAssignees(
    tenant: TenantContext,
    cardId: string,
    userIds: string[],
  ): Promise<CardDetailRecord | null>;
  addAssignee(
    tenant: TenantContext,
    cardId: string,
    userId: string,
  ): Promise<CardDetailRecord | null>;
  removeAssignee(
    tenant: TenantContext,
    cardId: string,
    userId: string,
  ): Promise<CardDetailRecord | null>;
  create(
    tenant: TenantContext,
    list: CardListRecord,
    userId: string,
    input: CreateCardRecordInput,
  ): Promise<CardRecord>;
  update(
    tenant: TenantContext,
    cardId: string,
    input: UpdateCardRecordInput,
  ): Promise<CardRecord | null>;
  softDelete(tenant: TenantContext, cardId: string, deletedAt: Date): Promise<boolean>;
  move(
    tenant: TenantContext,
    cardId: string,
    targetListId: string,
    bounds: CardMoveBounds,
  ): Promise<CardRecord | null>;
}

const cardSelect = {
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
} satisfies Prisma.CardSelect;

const cardAssigneeSelect = {
  userId: true,
  createdAt: true,
  user: { select: { name: true, email: true } },
} satisfies Prisma.CardAssigneeSelect;

const cardLabelSelect = {
  label: {
    select: {
      id: true,
      boardId: true,
      name: true,
      color: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.CardLabelSelect;

function activeCardWhere(tenant: TenantContext, listId: string): Prisma.CardWhereInput {
  return {
    ...tenantWhere(tenant),
    listId,
    deletedAt: null,
  };
}

async function findCard(tenant: TenantContext, cardId: string): Promise<CardWithListRecord | null> {
  const card = await prisma.card.findFirst({
    where: {
      id: cardId,
      ...tenantWhere(tenant),
      deletedAt: null,
      list: { board: { deletedAt: null } },
    },
    select: {
      ...cardSelect,
      list: {
        select: {
          archivedAt: true,
          board: { select: { projectId: true } },
        },
      },
    },
  });

  if (!card) {
    return null;
  }

  const { list, ...record } = card;

  return {
    ...record,
    projectId: list.board.projectId,
    listArchivedAt: list.archivedAt,
  };
}

async function findCardDetail(
  tenant: TenantContext,
  cardId: string,
): Promise<CardDetailRecord | null> {
  const card = await prisma.card.findFirst({
    where: {
      id: cardId,
      ...tenantWhere(tenant),
      deletedAt: null,
      list: { board: { deletedAt: null } },
    },
    select: {
      ...cardSelect,
      list: {
        select: {
          archivedAt: true,
          board: { select: { projectId: true } },
        },
      },
      assignees: {
        orderBy: { createdAt: "asc" },
        select: cardAssigneeSelect,
      },
      labels: {
        orderBy: { createdAt: "asc" },
        select: cardLabelSelect,
      },
      checklistItems: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          cardId: true,
          content: true,
          position: true,
          completedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      subtasks: {
        where: { deletedAt: null },
        orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          completedAt: true,
          createdAt: true,
          updatedAt: true,
          assignees: {
            orderBy: { createdAt: "asc" },
            select: cardAssigneeSelect,
          },
        },
      },
    },
  });

  if (!card) {
    return null;
  }

  const projectId = card.list.board.projectId;
  const [customFieldDefinitions, customFieldValues] = await Promise.all([
    prisma.customField.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        key: true,
        name: true,
        type: true,
        options: true,
        required: true,
      },
    }),
    prisma.customFieldValue.findMany({
      where: {
        ...tenantWhere(tenant),
        cardId,
      },
      select: {
        fieldId: true,
        valueText: true,
        valueNumber: true,
        valueDate: true,
        valueOption: true,
      },
    }),
  ]);
  const valueByField = new Map(customFieldValues.map((value) => [value.fieldId, value]));

  const { list, assignees, labels, checklistItems, subtasks, ...record } = card;

  return {
    ...record,
    projectId,
    listArchivedAt: list.archivedAt,
    assignees: assignees.map(mapAssignee),
    labels: labels.map(({ label }) => label),
    checklistItems,
    subtasks: subtasks.map((subtask) => ({
      id: subtask.id,
      title: subtask.title,
      completedAt: subtask.completedAt,
      createdAt: subtask.createdAt,
      updatedAt: subtask.updatedAt,
      assignees: subtask.assignees.map(mapAssignee),
    })),
    customFields: customFieldDefinitions.map((field) => {
      const value = valueByField.get(field.id) ?? null;

      return {
        id: field.id,
        key: field.key,
        name: field.name,
        type: field.type,
        options: optionsFromJson(field.options),
        required: field.required,
        value: customFieldValue(field.type, value),
      };
    }),
  };
}

function optionsFromJson(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((entry): entry is string => typeof entry === "string");
}

function customFieldValue(
  type: CustomFieldType,
  value: {
    valueText: string | null;
    valueNumber: Prisma.Decimal | null;
    valueDate: Date | null;
    valueOption: string | null;
  } | null,
): string | number | null {
  if (value === null) {
    return null;
  }

  if (type === "text") {
    return value.valueText;
  }

  if (type === "number") {
    return value.valueNumber === null ? null : Number(value.valueNumber);
  }

  if (type === "date") {
    return value.valueDate === null ? null : value.valueDate.toISOString().slice(0, 10);
  }

  return value.valueOption;
}

function mapAssignee(assignee: {
  userId: string;
  createdAt: Date;
  user: { name: string | null; email: string };
}): CardAssigneeRecord {
  return {
    userId: assignee.userId,
    createdAt: assignee.createdAt,
    name: assignee.user.name,
    email: assignee.user.email,
  };
}

async function resolveBounds(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  listId: string,
  bounds: CardMoveBounds,
  excludeId: string,
): Promise<{ lower: string | null; upper: string | null }> {
  if (bounds.beforeId !== null && bounds.beforeId === bounds.afterId) {
    throw new InvalidMoveBoundsError("inverted_bounds");
  }

  if (bounds.beforeId === excludeId || bounds.afterId === excludeId) {
    throw new InvalidMoveBoundsError("self_reference");
  }

  const anchorIds = [bounds.beforeId, bounds.afterId].filter(
    (value): value is string => value !== null,
  );
  const anchors =
    anchorIds.length > 0
      ? await tx.card.findMany({
          where: {
            ...tenantWhere(tenant),
            id: { in: anchorIds },
          },
          select: { id: true, listId: true, position: true, deletedAt: true },
        })
      : [];
  const anchorById = new Map(anchors.map((anchor) => [anchor.id, anchor]));

  if (anchors.length !== anchorIds.length) {
    throw new InvalidMoveBoundsError("anchor_not_found");
  }

  for (const anchor of anchors) {
    if (anchor.listId !== listId || anchor.deletedAt !== null) {
      throw new InvalidMoveBoundsError("anchor_in_other_collection");
    }
  }

  let lower = bounds.beforeId === null ? null : (anchorById.get(bounds.beforeId)?.position ?? null);
  let upper = bounds.afterId === null ? null : (anchorById.get(bounds.afterId)?.position ?? null);

  if (bounds.beforeId !== null && bounds.afterId === null && lower !== null) {
    const next = await tx.card.findFirst({
      where: {
        ...activeCardWhere(tenant, listId),
        position: { gt: lower },
        id: { not: excludeId },
      },
      orderBy: { position: "asc" },
      select: { position: true },
    });
    upper = next?.position ?? null;
  }

  if (bounds.afterId !== null && bounds.beforeId === null && upper !== null) {
    const previous = await tx.card.findFirst({
      where: {
        ...activeCardWhere(tenant, listId),
        position: { lt: upper },
        id: { not: excludeId },
      },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    lower = previous?.position ?? null;
  }

  if (bounds.beforeId === null && bounds.afterId === null) {
    const last = await tx.card.findFirst({
      where: {
        ...activeCardWhere(tenant, listId),
        id: { not: excludeId },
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
  listId: string,
  bounds: { lower: string | null; upper: string | null },
  excludeId: string,
): Promise<string> {
  let { lower } = bounds;
  const { upper } = bounds;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = positionBetween(lower, upper);
    const conflict = await tx.card.findFirst({
      where: {
        ...tenantWhere(tenant),
        listId,
        position: candidate,
        deletedAt: null,
        id: { not: excludeId },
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

async function rebalanceCards(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  listId: string,
): Promise<void> {
  const cards = await tx.card.findMany({
    where: activeCardWhere(tenant, listId),
    orderBy: { position: "asc" },
    select: { id: true },
  });

  for (const card of cards) {
    await tx.card.update({
      where: { id: card.id },
      data: { position: `tmp:${card.id}` },
    });
  }

  for (const [index, card] of cards.entries()) {
    await tx.card.update({
      where: { id: card.id },
      data: { position: rebalancedPosition(index) },
    });
  }
}

async function allocateCardPosition(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  listId: string,
  bounds: CardMoveBounds,
  excludeId: string,
): Promise<string> {
  const resolved = await resolveBounds(tx, tenant, listId, bounds, excludeId);

  try {
    return await findFreePosition(tx, tenant, listId, resolved, excludeId);
  } catch (error) {
    if (!(error instanceof PositionExhaustedError)) {
      throw error;
    }

    await rebalanceCards(tx, tenant, listId);
    const rebalanced = await resolveBounds(tx, tenant, listId, bounds, excludeId);

    return findFreePosition(tx, tenant, listId, rebalanced, excludeId);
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

const newCardId = () => crypto.randomUUID();

export const cardServiceRepository: CardServiceRepository = {
  async findList(tenant, listId) {
    const list = await prisma.list.findFirst({
      where: {
        id: listId,
        ...tenantWhere(tenant),
        board: { deletedAt: null },
      },
      select: {
        id: true,
        boardId: true,
        archivedAt: true,
        board: { select: { projectId: true } },
      },
    });

    if (!list) {
      return null;
    }

    return {
      id: list.id,
      boardId: list.boardId,
      archivedAt: list.archivedAt,
      projectId: list.board.projectId,
    };
  },

  async list(tenant, listId) {
    return prisma.card.findMany({
      where: { ...activeCardWhere(tenant, listId), parentCardId: null },
      orderBy: { position: "asc" },
      select: cardSelect,
    });
  },

  findById(tenant, cardId) {
    return findCard(tenant, cardId);
  },

  findDetail(tenant, cardId) {
    return findCardDetail(tenant, cardId);
  },

  async findActiveMember(tenant, userId) {
    const membership = await prisma.membership.findFirst({
      where: {
        ...tenantWhere(tenant),
        userId,
        status: "active",
        user: { deletedAt: null },
      },
      select: { userId: true },
    });

    return membership;
  },

  async setAssignees(tenant, cardId, userIds) {
    const card = await prisma.card.findFirst({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { board: { deletedAt: null } },
      },
      select: { id: true },
    });

    if (!card) {
      return null;
    }

    await prisma.$transaction(async (tx) => {
      await tx.cardAssignee.deleteMany({ where: { cardId } });

      if (userIds.length > 0) {
        await tx.cardAssignee.createMany({
          data: userIds.map((userId) => ({
            cardId,
            userId,
            organizationId: tenant.organizationId,
          })),
          skipDuplicates: true,
        });
      }
    });

    return findCardDetail(tenant, cardId);
  },

  async addAssignee(tenant, cardId, userId) {
    const card = await prisma.card.findFirst({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { board: { deletedAt: null } },
      },
      select: { id: true },
    });

    if (!card) {
      return null;
    }

    await prisma.cardAssignee.upsert({
      where: { cardId_userId: { cardId, userId } },
      update: {},
      create: { cardId, userId, organizationId: tenant.organizationId },
    });

    return findCardDetail(tenant, cardId);
  },

  async removeAssignee(tenant, cardId, userId) {
    const card = await prisma.card.findFirst({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { board: { deletedAt: null } },
      },
      select: { id: true },
    });

    if (!card) {
      return null;
    }

    await prisma.cardAssignee.deleteMany({ where: { cardId, userId } });

    return findCardDetail(tenant, cardId);
  },

  async create(tenant, list, userId, input) {
    return withPositionRetry(() =>
      prisma.$transaction(async (tx) => {
        const cardId = newCardId();
        const position = await allocateCardPosition(
          tx,
          tenant,
          list.id,
          { beforeId: null, afterId: null },
          cardId,
        );

        await lockProjectBacklog(tx, tenant, list.projectId);
        const [backlogRank] = await allocateBacklogRanks(tx, tenant, list.projectId, 1);

        return tx.card.create({
          data: {
            id: cardId,
            ...tenantWhere(tenant),
            boardId: list.boardId,
            listId: list.id,
            title: input.title,
            description: input.description,
            type: input.type,
            dueDate: input.dueDate,
            backlogRank: backlogRank ?? null,
            position,
            createdById: userId,
          },
          select: cardSelect,
        });
      }),
    );
  },

  async update(tenant, cardId, input) {
    const result = await prisma.card.updateMany({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { archivedAt: null, board: { deletedAt: null } },
      },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return findCard(tenant, cardId);
  },

  async softDelete(tenant, cardId, deletedAt) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.card.updateMany({
        where: {
          id: cardId,
          ...tenantWhere(tenant),
          deletedAt: null,
          list: { archivedAt: null, board: { deletedAt: null } },
        },
        data: {
          deletedAt,
          position: cardId,
        },
      });

      if (result.count === 0) {
        return false;
      }

      const subtasks = await tx.card.findMany({
        where: {
          parentCardId: cardId,
          ...tenantWhere(tenant),
          deletedAt: null,
        },
        select: { id: true },
      });

      for (const subtask of subtasks) {
        await tx.card.update({
          where: { id: subtask.id },
          data: { deletedAt, position: subtask.id },
        });
      }

      return true;
    });
  },

  async move(tenant, cardId, targetListId, bounds) {
    return withPositionRetry(() =>
      prisma.$transaction(async (tx) => {
        const current = await tx.card.findFirst({
          where: {
            id: cardId,
            ...tenantWhere(tenant),
            parentCardId: null,
            deletedAt: null,
            list: { archivedAt: null, board: { deletedAt: null } },
          },
          select: { id: true },
        });

        if (!current) {
          return null;
        }

        const position = await allocateCardPosition(tx, tenant, targetListId, bounds, cardId);

        return tx.card.update({
          where: { id: cardId },
          data: { listId: targetListId, position },
          select: cardSelect,
        });
      }),
    );
  },
};
