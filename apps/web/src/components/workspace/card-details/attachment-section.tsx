"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, Paperclip, RotateCcw, Trash2, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import {
  completeAttachment,
  deleteAttachment,
  fetchAttachmentDownload,
  presignAttachment,
  workspaceKeys,
} from "@/lib/api/workspace";
import {
  ATTACHMENT_ALLOWED_MIME_TYPES,
  formatFileSize,
  uploadFileWithProgress,
  validateAttachmentFile,
} from "@/lib/attachments";
import { useCardAttachments } from "@/lib/board/use-collaboration";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

import type { WorkspaceAttachment } from "@/lib/api/workspace";

interface AttachmentSectionProps {
  cardId: string;
  canEdit: boolean;
  canModerate: boolean;
  currentUserId: string;
}

export function AttachmentSection({
  cardId,
  canEdit,
  canModerate,
  currentUserId,
}: AttachmentSectionProps) {
  const t = useTranslations("CardDetail");
  const locale = useLocale();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const attachmentsQuery = useCardAttachments(organizationId, cardId, true);
  const queryClient = useQueryClient();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadButtonRef = useRef<HTMLButtonElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingRetry, setPendingRetry] = useState<{
    file: File;
    attachmentId?: string;
  } | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceAttachment | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  async function invalidate(): Promise<void> {
    await queryClient.invalidateQueries({
      queryKey: workspaceKeys.cardAttachments(cardId),
    });
  }

  async function startUpload(file: File, retryAttachmentId?: string): Promise<void> {
    const validation = validateAttachmentFile(file);

    if (validation === "type") {
      setUploadError(t("attachmentInvalidType"));
      setPendingRetry(null);
      return;
    }

    if (validation === "size") {
      setUploadError(t("attachmentTooLarge"));
      setPendingRetry(null);
      return;
    }

    setUploading(true);
    setProgress(0);
    setUploadError(null);
    let attachmentId = retryAttachmentId;

    try {
      const presigned = await presignAttachment(requireOrganization(), cardId, {
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        ...(retryAttachmentId ? { attachmentId: retryAttachmentId } : {}),
      });

      attachmentId = presigned.attachment.id;
      await uploadFileWithProgress(
        presigned.uploadUrl,
        file,
        { "Content-Type": file.type },
        setProgress,
      );
      await completeAttachment(requireOrganization(), cardId, presigned.attachment.id);
      await invalidate();
      setPendingRetry(null);
      setStatus(t("attachmentUploaded", { name: file.name }));
      toast.success(t("attachmentUploaded", { name: file.name }));
    } catch (cause) {
      const message = workspaceErrorMessage(cause, t);

      setUploadError(message);
      setPendingRetry({ file, ...(attachmentId ? { attachmentId } : {}) });
    } finally {
      setUploading(false);
    }
  }

  async function handleFile(file: File | undefined): Promise<void> {
    if (!file) {
      return;
    }

    await startUpload(file);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleDownload(attachment: WorkspaceAttachment): Promise<void> {
    setDownloadError(null);

    try {
      const download = await fetchAttachmentDownload(requireOrganization(), attachment.id);

      window.open(download.url, "_blank", "noopener,noreferrer");
    } catch (cause) {
      setDownloadError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }

    setDeleteError(null);

    try {
      await deleteAttachment(requireOrganization(), deleteTarget.id);
      await invalidate();
      setStatus(t("attachmentDeleted", { name: deleteTarget.fileName }));
      toast.success(t("attachmentDeleted", { name: deleteTarget.fileName }));
      setDeleteTarget(null);
      requestAnimationFrame(() => uploadButtonRef.current?.focus());
    } catch (cause) {
      setDeleteError(workspaceErrorMessage(cause, t));
    }
  }

  if (attachmentsQuery.isLoading) {
    return <LoadingState label={t("attachmentsLoading")} rows={2} />;
  }

  if (attachmentsQuery.isError) {
    return (
      <ErrorState
        title={t("attachmentsErrorTitle")}
        description={t("attachmentsErrorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void attachmentsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-3">
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      {attachmentsQuery.attachments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("attachmentsEmpty")}</p>
      ) : (
        <ul className="space-y-1.5">
          {attachmentsQuery.attachments.map((attachment) => {
            const canManage = attachment.uploader.id === currentUserId || canModerate;

            return (
              <li
                key={attachment.id}
                className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
              >
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium" title={attachment.fileName}>
                    {attachment.fileName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatFileSize(attachment.sizeBytes, locale)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={t("attachmentDownload", { name: attachment.fileName })}
                  onClick={() => void handleDownload(attachment)}
                >
                  <Download aria-hidden="true" />
                </Button>
                {canEdit && canManage ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 text-danger"
                    aria-label={t("attachmentDelete", { name: attachment.fileName })}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(attachment);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {downloadError ? <FormAlert message={downloadError} /> : null}

      {canEdit ? (
        <div className="space-y-2">
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void handleFile(event.dataTransfer.files[0]);
            }}
            className="rounded-md border border-dashed border-border px-3 py-3 text-center"
          >
            <label htmlFor={inputId} className="sr-only">
              {t("attachmentUploadLabel")}
            </label>
            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              accept={ATTACHMENT_ALLOWED_MIME_TYPES.join(",")}
              disabled={uploading}
              onChange={(event) => void handleFile(event.target.files?.[0])}
              className="sr-only"
            />
            <Button
              ref={uploadButtonRef}
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload aria-hidden="true" />
              {t("attachmentUpload")}
            </Button>
            <p className="mt-1.5 text-xs text-muted-foreground">{t("attachmentDropHint")}</p>
          </div>

          {uploading ? (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{t("attachmentUploading")}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  role="progressbar"
                  aria-label={t("attachmentProgressLabel")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  className="h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}

          {uploadError ? (
            <div className="space-y-1.5">
              <FormAlert message={uploadError} />
              {pendingRetry ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => void startUpload(pendingRetry.file, pendingRetry.attachmentId)}
                >
                  <RotateCcw aria-hidden="true" />
                  {t("attachmentRetry")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("attachmentDeleteTitle")}</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? t("attachmentDeleteDescription", { name: deleteTarget.fileName })
                : t("attachmentDeleteDescription", { name: "" })}
            </DialogDescription>
          </DialogHeader>
          {deleteError ? <FormAlert message={deleteError} /> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteTarget === null}
              onClick={() => void handleDelete()}
            >
              {t("attachmentDeleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
