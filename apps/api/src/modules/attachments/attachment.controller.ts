import {
  attachmentParamsSchema,
  completeAttachmentRequestSchema,
  presignAttachmentRequestSchema,
} from "../../lib/contracts/attachments.js";
import { cardParamsSchema } from "../../lib/contracts/cards.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { AttachmentRecord } from "./attachment.repository.js";
import type { AttachmentService } from "./attachment.service.js";
import type { Request, Response } from "express";

function publicAttachment(attachment: AttachmentRecord) {
  return {
    id: attachment.id,
    cardId: attachment.cardId,
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
    sizeBytes: attachment.sizeBytes,
    status: attachment.status,
    uploader: {
      id: attachment.uploader.id,
      name: attachment.uploader.name,
      email: attachment.uploader.email,
    },
    createdAt: attachment.createdAt.toISOString(),
  };
}

export interface AttachmentController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  presign(context: AuthContext, request: Request, response: Response): Promise<void>;
  complete(context: AuthContext, request: Request, response: Response): Promise<void>;
  download(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createAttachmentController(service: AttachmentService): AttachmentController {
  return {
    async list(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const attachments = await service.list(context, cardId);

      response.status(200).json({ attachments: attachments.map(publicAttachment) });
    },

    async presign(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = presignAttachmentRequestSchema.parse(request.body);
      const result = await service.presign(context, cardId, input);

      response.status(201).json({
        attachment: publicAttachment(result.attachment),
        uploadUrl: result.uploadUrl,
        method: result.method,
        expiresAt: result.expiresAt.toISOString(),
      });
    },

    async complete(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = completeAttachmentRequestSchema.parse(request.body);
      const attachment = await service.complete(context, cardId, input);

      response.status(200).json({ attachment: publicAttachment(attachment) });
    },

    async download(context, request, response) {
      const { attachmentId } = attachmentParamsSchema.parse(request.params);
      const result = await service.download(context, attachmentId);

      response.status(200).json({
        url: result.url,
        fileName: result.fileName,
        expiresAt: result.expiresAt.toISOString(),
      });
    },

    async remove(context, request, response) {
      const { attachmentId } = attachmentParamsSchema.parse(request.params);

      await service.remove(context, attachmentId);

      response.status(204).send();
    },
  };
}
