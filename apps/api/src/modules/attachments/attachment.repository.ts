import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { AttachmentStatus, Prisma } from "@prisma/client";

export interface AttachmentUploaderRecord {
  id: string;
  name: string | null;
  email: string;
}

export interface AttachmentRecord {
  id: string;
  cardId: string;
  uploaderId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  status: AttachmentStatus;
  createdAt: Date;
  uploader: AttachmentUploaderRecord;
}

export interface AttachmentWithContextRecord extends AttachmentRecord {
  boardId: string;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface AttachmentCardRecord {
  id: string;
  boardId: string;
  projectId: string;
  listArchivedAt: Date | null;
}

export interface CreateAttachmentRecordInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface AttachmentServiceRepository {
  findCard(tenant: TenantContext, cardId: string): Promise<AttachmentCardRecord | null>;
  listReady(tenant: TenantContext, cardId: string): Promise<AttachmentRecord[]>;
  findById(
    tenant: TenantContext,
    attachmentId: string,
  ): Promise<AttachmentWithContextRecord | null>;
  findPendingForUploader(
    tenant: TenantContext,
    attachmentId: string,
    cardId: string,
    uploaderId: string,
  ): Promise<AttachmentRecord | null>;
  createPending(
    tenant: TenantContext,
    cardId: string,
    uploaderId: string,
    input: CreateAttachmentRecordInput,
  ): Promise<AttachmentRecord>;
  markReady(tenant: TenantContext, attachmentId: string): Promise<AttachmentRecord | null>;
  remove(tenant: TenantContext, attachmentId: string): Promise<boolean>;
}

const attachmentSelect = {
  id: true,
  cardId: true,
  uploaderId: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  storageKey: true,
  status: true,
  createdAt: true,
  uploader: { select: { id: true, name: true, email: true } },
} satisfies Prisma.AttachmentSelect;

function visibleCardWhere(tenant: TenantContext): Prisma.CardWhereInput {
  return {
    ...tenantWhere(tenant),
    deletedAt: null,
    list: { board: { deletedAt: null } },
  };
}

export const attachmentServiceRepository: AttachmentServiceRepository = {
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

  listReady(tenant, cardId) {
    return prisma.attachment.findMany({
      where: {
        ...tenantWhere(tenant),
        cardId,
        status: "ready",
        card: visibleCardWhere(tenant),
      },
      orderBy: { createdAt: "asc" },
      select: attachmentSelect,
    });
  },

  async findById(tenant, attachmentId) {
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        ...tenantWhere(tenant),
        card: visibleCardWhere(tenant),
      },
      select: {
        ...attachmentSelect,
        card: {
          select: {
            boardId: true,
            list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
          },
        },
      },
    });

    if (!attachment) {
      return null;
    }

    const { card, ...record } = attachment;

    return {
      ...record,
      boardId: card.boardId,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
    };
  },

  findPendingForUploader(tenant, attachmentId, cardId, uploaderId) {
    return prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        ...tenantWhere(tenant),
        cardId,
        uploaderId,
        status: "pending",
        card: visibleCardWhere(tenant),
      },
      select: attachmentSelect,
    });
  },

  createPending(tenant, cardId, uploaderId, input) {
    return prisma.attachment.create({
      data: {
        ...tenantWhere(tenant),
        cardId,
        uploaderId,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey: input.storageKey,
        status: "pending",
      },
      select: attachmentSelect,
    });
  },

  async markReady(tenant, attachmentId) {
    const result = await prisma.attachment.updateMany({
      where: {
        id: attachmentId,
        ...tenantWhere(tenant),
        status: "pending",
      },
      data: { status: "ready" },
    });

    if (result.count === 0) {
      return null;
    }

    return prisma.attachment.findFirst({
      where: { id: attachmentId, ...tenantWhere(tenant) },
      select: attachmentSelect,
    });
  },

  async remove(tenant, attachmentId) {
    const result = await prisma.attachment.deleteMany({
      where: {
        id: attachmentId,
        ...tenantWhere(tenant),
      },
    });

    return result.count > 0;
  },
};
