import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface CommentAuthorRecord {
  id: string;
  name: string | null;
  email: string;
}

export interface CommentRecord {
  id: string;
  cardId: string;
  authorId: string;
  body: string;
  mentions: string[];
  createdAt: Date;
  updatedAt: Date;
  author: CommentAuthorRecord;
}

export interface CommentWithContextRecord extends CommentRecord {
  projectId: string;
  boardId: string;
  listArchivedAt: Date | null;
}

export interface CommentCardRecord {
  id: string;
  boardId: string;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface CommentMemberRecord {
  userId: string;
}

export interface UpdateCommentRecordInput {
  body?: string;
  mentions?: string[];
}

export interface CommentServiceRepository {
  findCard(tenant: TenantContext, cardId: string): Promise<CommentCardRecord | null>;
  list(tenant: TenantContext, cardId: string): Promise<CommentRecord[]>;
  findById(tenant: TenantContext, commentId: string): Promise<CommentWithContextRecord | null>;
  findActiveMember(tenant: TenantContext, userId: string): Promise<CommentMemberRecord | null>;
  create(
    tenant: TenantContext,
    cardId: string,
    authorId: string,
    body: string,
    mentions: string[],
  ): Promise<CommentRecord>;
  update(
    tenant: TenantContext,
    commentId: string,
    input: UpdateCommentRecordInput,
  ): Promise<CommentRecord | null>;
  softDelete(tenant: TenantContext, commentId: string, deletedAt: Date): Promise<boolean>;
}

const commentSelect = {
  id: true,
  cardId: true,
  authorId: true,
  body: true,
  mentions: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { id: true, name: true, email: true } },
} satisfies Prisma.CommentSelect;

function visibleCardWhere(tenant: TenantContext): Prisma.CardWhereInput {
  return {
    ...tenantWhere(tenant),
    deletedAt: null,
    list: { board: { deletedAt: null } },
  };
}

export const commentServiceRepository: CommentServiceRepository = {
  async findCard(tenant, cardId) {
    const card = await prisma.card.findFirst({
      where: { id: cardId, ...visibleCardWhere(tenant) },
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

  list(tenant, cardId) {
    return prisma.comment.findMany({
      where: {
        ...tenantWhere(tenant),
        cardId,
        deletedAt: null,
        card: visibleCardWhere(tenant),
      },
      orderBy: { createdAt: "asc" },
      select: commentSelect,
    });
  },

  async findById(tenant, commentId) {
    const comment = await prisma.comment.findFirst({
      where: {
        id: commentId,
        ...tenantWhere(tenant),
        deletedAt: null,
        card: visibleCardWhere(tenant),
      },
      select: {
        ...commentSelect,
        card: {
          select: {
            boardId: true,
            list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
          },
        },
      },
    });

    if (!comment) {
      return null;
    }

    const { card, ...record } = comment;

    return {
      ...record,
      boardId: card.boardId,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
    };
  },

  findActiveMember(tenant, userId) {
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

  create(tenant, cardId, authorId, body, mentions) {
    return prisma.comment.create({
      data: {
        ...tenantWhere(tenant),
        cardId,
        authorId,
        body,
        mentions,
      },
      select: commentSelect,
    });
  },

  async update(tenant, commentId, input) {
    const result = await prisma.comment.updateMany({
      where: {
        id: commentId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: {
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.mentions !== undefined ? { mentions: input.mentions } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return prisma.comment.findFirst({
      where: { id: commentId, ...tenantWhere(tenant) },
      select: commentSelect,
    });
  },

  async softDelete(tenant, commentId, deletedAt) {
    const result = await prisma.comment.updateMany({
      where: {
        id: commentId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: { deletedAt },
    });

    return result.count > 0;
  },
};
