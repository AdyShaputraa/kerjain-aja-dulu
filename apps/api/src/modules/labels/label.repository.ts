import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface LabelRecord {
  id: string;
  boardId: string;
  name: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LabelWithProjectRecord extends LabelRecord {
  projectId: string;
}

export interface LabelBoardRecord {
  id: string;
  projectId: string;
}

export interface LabelCardRecord {
  id: string;
  boardId: string;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface CreateLabelRecordInput {
  name: string;
  color: string;
}

export interface UpdateLabelRecordInput {
  name?: string;
  color?: string;
}

export interface LabelServiceRepository {
  findBoard(tenant: TenantContext, boardId: string): Promise<LabelBoardRecord | null>;
  list(tenant: TenantContext, boardId: string): Promise<LabelRecord[]>;
  findById(tenant: TenantContext, labelId: string): Promise<LabelWithProjectRecord | null>;
  create(
    tenant: TenantContext,
    boardId: string,
    input: CreateLabelRecordInput,
  ): Promise<LabelRecord>;
  update(
    tenant: TenantContext,
    labelId: string,
    input: UpdateLabelRecordInput,
  ): Promise<LabelWithProjectRecord | null>;
  remove(tenant: TenantContext, labelId: string): Promise<boolean>;
  findCard(tenant: TenantContext, cardId: string): Promise<LabelCardRecord | null>;
  assign(tenant: TenantContext, cardId: string, labelId: string): Promise<void>;
  unassign(tenant: TenantContext, cardId: string, labelId: string): Promise<void>;
}

const labelSelect = {
  id: true,
  boardId: true,
  name: true,
  color: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.LabelSelect;

async function findLabel(
  tenant: TenantContext,
  labelId: string,
): Promise<LabelWithProjectRecord | null> {
  const label = await prisma.label.findFirst({
    where: {
      id: labelId,
      ...tenantWhere(tenant),
      board: { deletedAt: null },
    },
    select: {
      ...labelSelect,
      board: { select: { projectId: true } },
    },
  });

  if (!label) {
    return null;
  }

  const { board, ...record } = label;

  return { ...record, projectId: board.projectId };
}

export const labelServiceRepository: LabelServiceRepository = {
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

  list(tenant, boardId) {
    return prisma.label.findMany({
      where: {
        ...tenantWhere(tenant),
        boardId,
        board: { deletedAt: null },
      },
      orderBy: { name: "asc" },
      select: labelSelect,
    });
  },

  findById(tenant, labelId) {
    return findLabel(tenant, labelId);
  },

  create(tenant, boardId, input) {
    return prisma.label.create({
      data: {
        ...tenantWhere(tenant),
        boardId,
        name: input.name,
        color: input.color,
      },
      select: labelSelect,
    });
  },

  async update(tenant, labelId, input) {
    const result = await prisma.label.updateMany({
      where: {
        id: labelId,
        ...tenantWhere(tenant),
        board: { deletedAt: null },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return findLabel(tenant, labelId);
  },

  async remove(tenant, labelId) {
    const result = await prisma.label.deleteMany({
      where: {
        id: labelId,
        ...tenantWhere(tenant),
        board: { deletedAt: null },
      },
    });

    return result.count > 0;
  },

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

  async assign(tenant, cardId, labelId) {
    await prisma.cardLabel.upsert({
      where: { cardId_labelId: { cardId, labelId } },
      update: {},
      create: {
        cardId,
        labelId,
        organizationId: tenant.organizationId,
      },
    });
  },

  async unassign(tenant, cardId, labelId) {
    await prisma.cardLabel.deleteMany({
      where: { cardId, labelId, card: tenantWhere(tenant) },
    });
  },
};
