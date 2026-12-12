import { randomUUID } from "node:crypto";

import { AppError } from "../../lib/app-error.js";
import {
  ATTACHMENT_ALLOWED_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_URL_TTL_SECONDS,
} from "../../lib/contracts/attachments.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CompleteAttachmentRequest,
  PresignAttachmentRequest,
} from "../../lib/contracts/attachments.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ObjectStorage } from "../../lib/storage.js";
import type { ProjectAuthorization, ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  AttachmentCardRecord,
  AttachmentRecord,
  AttachmentServiceRepository,
  AttachmentWithContextRecord,
} from "./attachment.repository.js";

export interface PresignAttachmentResult {
  attachment: AttachmentRecord;
  uploadUrl: string;
  method: "PUT";
  expiresAt: Date;
}

export interface AttachmentDownloadResult {
  url: string;
  fileName: string;
  expiresAt: Date;
}

export interface AttachmentServiceDeps {
  repository: AttachmentServiceRepository;
  authorizer: ProjectAuthorizer;
  storage: ObjectStorage;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface AttachmentService {
  list(context: AuthContext, cardId: string): Promise<AttachmentRecord[]>;
  presign(
    context: AuthContext,
    cardId: string,
    input: PresignAttachmentRequest,
  ): Promise<PresignAttachmentResult>;
  complete(
    context: AuthContext,
    cardId: string,
    input: CompleteAttachmentRequest,
  ): Promise<AttachmentRecord>;
  download(context: AuthContext, attachmentId: string): Promise<AttachmentDownloadResult>;
  remove(context: AuthContext, attachmentId: string): Promise<void>;
}

function isModerator(authorization: ProjectAuthorization): boolean {
  return authorization.effective.role === "owner" || authorization.effective.role === "admin";
}

function safeStorageName(fileName: string): string {
  const normalized = fileName
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^[._]+/, "")
    .slice(0, 120);

  return normalized.length > 0 ? normalized : "file";
}

function normalizeContentType(value: string | null): string | null {
  return value?.split(";")[0]?.trim().toLowerCase() ?? null;
}

export function createAttachmentService(deps: AttachmentServiceDeps): AttachmentService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadCard(context: AuthContext, cardId: string): Promise<AttachmentCardRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function loadAttachment(
    context: AuthContext,
    attachmentId: string,
  ): Promise<AttachmentWithContextRecord> {
    const attachment = requireTenantResource(
      await deps.repository.findById(context.tenant, attachmentId),
    );

    if (attachment.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return attachment;
  }

  function validateFile(input: PresignAttachmentRequest): void {
    if (!(ATTACHMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(input.mimeType)) {
      throw new AppError(400, "Validation Error", "This file type is not allowed.", {
        code: "ATTACHMENT_TYPE_NOT_ALLOWED",
        errors: [{ path: "mimeType", message: "Choose an allowed file type." }],
      });
    }

    if (input.sizeBytes > ATTACHMENT_MAX_BYTES) {
      throw new AppError(400, "Validation Error", "The file is too large.", {
        code: "ATTACHMENT_TOO_LARGE",
        errors: [
          {
            path: "sizeBytes",
            message: `Files must be at most ${Math.floor(ATTACHMENT_MAX_BYTES / (1024 * 1024))} MB.`,
          },
        ],
      });
    }
  }

  function storageKey(context: AuthContext, cardId: string, fileName: string): string {
    return `organizations/${context.tenant.organizationId}/cards/${cardId}/${randomUUID()}-${safeStorageName(fileName)}`;
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    attachment: AttachmentRecord,
    card: { boardId: string; projectId: string },
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? now();

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: attachment.id,
        version: version.toISOString(),
        boardId: card.boardId,
        projectId: card.projectId,
        cardId: attachment.cardId,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        ...extra,
      },
      dedupeKey: `${name}:${attachment.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  return {
    async list(context, cardId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:read");

      return deps.repository.listReady(context.tenant, cardId);
    },

    async presign(context, cardId, input) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:create");
      validateFile(input);

      let attachment: AttachmentRecord;

      if (input.attachmentId !== undefined) {
        const pending = requireTenantResource(
          await deps.repository.findPendingForUploader(
            context.tenant,
            input.attachmentId,
            cardId,
            context.userId,
          ),
        );

        if (
          pending.fileName !== input.fileName ||
          pending.mimeType !== input.mimeType ||
          pending.sizeBytes !== input.sizeBytes
        ) {
          throw new AppError(
            400,
            "Validation Error",
            "The retry does not match the pending attachment.",
            { code: "ATTACHMENT_RETRY_MISMATCH" },
          );
        }

        attachment = pending;
      } else {
        attachment = await deps.repository.createPending(context.tenant, cardId, context.userId, {
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          storageKey: storageKey(context, cardId, input.fileName),
        });
      }

      const presigned = await deps.storage.presignUpload({
        key: attachment.storageKey,
        contentType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        expiresInSeconds: ATTACHMENT_URL_TTL_SECONDS,
      });

      return {
        attachment,
        uploadUrl: presigned.url,
        method: "PUT",
        expiresAt: presigned.expiresAt,
      };
    },

    async complete(context, cardId, input) {
      const card = await loadCard(context, cardId);
      const authorization = await deps.authorizer.authorize(
        context,
        card.projectId,
        "content:update",
      );
      const attachment = requireTenantResource(
        await deps.repository.findById(context.tenant, input.attachmentId),
      );

      if (attachment.cardId !== cardId) {
        requireTenantResource(null);
      }

      if (attachment.uploaderId !== context.userId && !isModerator(authorization)) {
        throw new AppError(403, "Forbidden", "Only the uploader can complete this upload.", {
          code: "ATTACHMENT_FORBIDDEN",
        });
      }

      if (attachment.status === "ready") {
        return attachment;
      }

      const metadata = await deps.storage.headObject(attachment.storageKey);

      if (metadata === null) {
        throw new AppError(400, "Validation Error", "The uploaded object was not found.", {
          code: "ATTACHMENT_UPLOAD_MISSING",
        });
      }

      if (metadata.contentLength !== attachment.sizeBytes) {
        throw new AppError(400, "Validation Error", "The uploaded file size does not match.", {
          code: "ATTACHMENT_SIZE_MISMATCH",
        });
      }

      const uploadedType = normalizeContentType(metadata.contentType);

      if (uploadedType !== null && uploadedType !== attachment.mimeType) {
        throw new AppError(400, "Validation Error", "The uploaded file type does not match.", {
          code: "ATTACHMENT_TYPE_MISMATCH",
        });
      }

      const ready = requireTenantResource(
        await deps.repository.markReady(context.tenant, attachment.id),
      );

      publishEvent("attachment.uploaded", context, ready, card, {}, ready.createdAt);

      return ready;
    },

    async download(context, attachmentId) {
      const attachment = await loadAttachment(context, attachmentId);

      await deps.authorizer.authorize(context, attachment.projectId, "content:read");

      if (attachment.status !== "ready") {
        requireTenantResource(null);
      }

      const presigned = await deps.storage.presignDownload({
        key: attachment.storageKey,
        fileName: attachment.fileName,
        contentType: attachment.mimeType,
        expiresInSeconds: ATTACHMENT_URL_TTL_SECONDS,
      });

      return {
        url: presigned.url,
        fileName: attachment.fileName,
        expiresAt: presigned.expiresAt,
      };
    },

    async remove(context, attachmentId) {
      const attachment = await loadAttachment(context, attachmentId);
      const authorization = await deps.authorizer.authorize(
        context,
        attachment.projectId,
        "content:update",
      );

      if (attachment.uploaderId !== context.userId && !isModerator(authorization)) {
        throw new AppError(403, "Forbidden", "Only the uploader can delete this attachment.", {
          code: "ATTACHMENT_FORBIDDEN",
        });
      }

      await deps.storage.deleteObject(attachment.storageKey);

      const removed = await deps.repository.remove(context.tenant, attachment.id);

      if (!removed) {
        requireTenantResource(null);
      }

      publishEvent("attachment.deleted", context, attachment, attachment);
    },
  };
}
