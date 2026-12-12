import { z } from "../zod.js";

export const ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;
export const ATTACHMENT_URL_TTL_SECONDS = 10 * 60;

export const ATTACHMENT_ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "application/zip",
] as const;

export const attachmentFileNameSchema = z
  .string()
  .trim()
  .min(1, "File name is required.")
  .max(255, "File name must be at most 255 characters.")
  .refine(
    (value) =>
      !value.includes("/") &&
      !value.includes("\\") &&
      ![...value].some((character) => character.charCodeAt(0) < 32),
    {
      message: "File name must not contain path separators or control characters.",
    },
  );

export const attachmentMimeTypeSchema = z.enum(ATTACHMENT_ALLOWED_MIME_TYPES, {
  error: "This file type is not allowed.",
});

export const attachmentSizeSchema = z
  .number()
  .int("File size must be a whole number of bytes.")
  .positive("File size must be greater than zero.")
  .max(
    ATTACHMENT_MAX_BYTES,
    `Files must be at most ${Math.floor(ATTACHMENT_MAX_BYTES / (1024 * 1024))} MB.`,
  );

export const attachmentUploaderSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  email: z.string(),
});

export const attachmentSchema = z.object({
  id: z.uuid(),
  cardId: z.uuid(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  status: z.enum(["pending", "ready"]),
  uploader: attachmentUploaderSchema,
  createdAt: z.string(),
});

export const attachmentResponseSchema = z.object({
  attachment: attachmentSchema,
});

export const attachmentCollectionResponseSchema = z.object({
  attachments: z.array(attachmentSchema),
});

export const attachmentParamsSchema = z.object({
  attachmentId: z.uuid("Attachment id must be a valid UUID."),
});

export const presignAttachmentRequestSchema = z.object({
  fileName: attachmentFileNameSchema,
  mimeType: attachmentMimeTypeSchema,
  sizeBytes: attachmentSizeSchema,
  attachmentId: z.uuid("attachmentId must be a valid UUID.").optional(),
});

export const completeAttachmentRequestSchema = z.object({
  attachmentId: z.uuid("attachmentId must be a valid UUID."),
});

export const presignAttachmentResponseSchema = z.object({
  attachment: attachmentSchema,
  uploadUrl: z.string(),
  method: z.literal("PUT"),
  expiresAt: z.string(),
});

export const attachmentDownloadResponseSchema = z.object({
  url: z.string(),
  fileName: z.string(),
  expiresAt: z.string(),
});

export type PresignAttachmentRequest = z.infer<typeof presignAttachmentRequestSchema>;
export type CompleteAttachmentRequest = z.infer<typeof completeAttachmentRequestSchema>;
