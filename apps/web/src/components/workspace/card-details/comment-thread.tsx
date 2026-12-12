"use client";

import { Pencil, Send, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { LoadingState, ErrorState } from "@/components/states";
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
import { useCardComments, useCommentMutations } from "@/lib/board/use-collaboration";
import { applyMention, findMentionQuery } from "@/lib/mentions";
import { cn } from "@/lib/utils";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

import type { CommentAuthor, ProjectAccessMember, WorkspaceComment } from "@/lib/api/workspace";

interface CommentThreadProps {
  cardId: string;
  currentUser: CommentAuthor;
  canComment: boolean;
  canModerate: boolean;
  members: ProjectAccessMember[];
}

function memberName(member: { name: string | null; email: string }): string {
  return member.name?.trim() || member.email;
}

function initials(name: string): string {
  const parts = name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function CommentThread({
  cardId,
  currentUser,
  canComment,
  canModerate,
  members,
}: CommentThreadProps) {
  const t = useTranslations("CardDetail");
  const format = useFormatter();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const commentsQuery = useCardComments(organizationId, cardId, true);
  const mutations = useCommentMutations(organizationId, cardId);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [mentionState, setMentionState] = useState<ReturnType<typeof findMentionQuery>>(null);
  const [activeMention, setActiveMention] = useState(0);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceComment | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const mentionMembers = mentionState
    ? members
        .filter((member) => {
          const query = mentionState.query.toLowerCase();

          if (query.length === 0) {
            return true;
          }

          return `${member.name ?? ""} ${member.email}`.toLowerCase().includes(query);
        })
        .slice(0, 6)
    : [];
  const memberById = new Map(members.map((member) => [member.userId, member]));

  function updateMention(value: string, caret: number): void {
    setMentionState(findMentionQuery(value, caret));
    setActiveMention(0);
  }

  function selectMention(member: ProjectAccessMember): void {
    if (!mentionState) {
      return;
    }

    const caret = mentionState.start + mentionState.query.length + 1;
    const result = applyMention(body, caret, mentionState, memberName(member));

    setBody(result.value);
    setMentions((current) =>
      current.includes(member.userId) ? current : [...current, member.userId],
    );
    setMentionState(null);

    requestAnimationFrame(() => {
      const textarea = textareaRef.current;

      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(result.caret, result.caret);
      }
    });
  }

  async function handleSubmit(): Promise<void> {
    const trimmed = body.trim();

    if (trimmed.length === 0) {
      return;
    }

    const keptMentions = mentions.filter((userId) => {
      const member = memberById.get(userId);

      return member !== undefined && trimmed.includes(`@${memberName(member)}`);
    });

    setComposerError(null);

    try {
      await mutations.createComment.mutateAsync({
        input: { body: trimmed, mentions: keptMentions },
        author: currentUser,
      });
      setBody("");
      setMentions([]);
      setMentionState(null);
      setStatus(t("commentSent"));
      toast.success(t("commentSent"));
      requestAnimationFrame(() => composerRef.current?.focus());
    } catch (cause) {
      setComposerError(workspaceErrorMessage(cause, t));
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (!mentionState || mentionMembers.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveMention((current) => (current + 1) % mentionMembers.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveMention((current) => (current - 1 + mentionMembers.length) % mentionMembers.length);
      return;
    }

    if (event.key === "Enter" || event.key === "Tab") {
      const member = mentionMembers[activeMention];

      if (member) {
        event.preventDefault();
        selectMention(member);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setMentionState(null);
    }
  }

  function startEditing(comment: WorkspaceComment): void {
    setEditingId(comment.id);
    setEditingBody(comment.body);
    setEditError(null);
  }

  async function handleEdit(comment: WorkspaceComment): Promise<void> {
    const trimmed = editingBody.trim();

    if (trimmed.length === 0) {
      setEditError(t("commentBodyRequired"));
      return;
    }

    setEditError(null);

    try {
      await mutations.updateComment.mutateAsync({
        commentId: comment.id,
        values: { body: trimmed, mentions: comment.mentions },
      });
      setEditingId(null);
      setStatus(t("commentUpdated"));
      toast.success(t("commentUpdated"));
    } catch (cause) {
      setEditError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }

    setDeleteError(null);

    try {
      await mutations.deleteComment.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
      setStatus(t("commentDeleted"));
      toast.success(t("commentDeleted"));
      requestAnimationFrame(() => composerRef.current?.focus());
    } catch (cause) {
      setDeleteError(workspaceErrorMessage(cause, t));
    }
  }

  if (commentsQuery.isLoading) {
    return <LoadingState label={t("commentsLoading")} rows={3} />;
  }

  if (commentsQuery.isError) {
    return (
      <ErrorState
        title={t("commentsErrorTitle")}
        description={t("commentsErrorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void commentsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>

      {commentsQuery.comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("commentsEmpty")}</p>
      ) : (
        <ol className="space-y-4">
          {commentsQuery.comments.map((comment) => {
            const authorName = memberName(comment.author);
            const canManage = comment.author.id === currentUser.id || canModerate;
            const edited =
              new Date(comment.updatedAt).getTime() - new Date(comment.createdAt).getTime() > 1000;

            return (
              <li key={comment.id} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground"
                >
                  {initials(authorName)}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{authorName}</span>
                    <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">
                      {format.dateTime(new Date(comment.createdAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                    {edited ? (
                      <span className="text-xs text-muted-foreground">{t("commentEdited")}</span>
                    ) : null}
                  </div>

                  {editingId === comment.id ? (
                    <div className="space-y-2">
                      <label className="sr-only" htmlFor={`edit-comment-${comment.id}`}>
                        {t("commentEditLabel", { name: authorName })}
                      </label>
                      <textarea
                        id={`edit-comment-${comment.id}`}
                        value={editingBody}
                        rows={3}
                        maxLength={10000}
                        onChange={(event) => setEditingBody(event.target.value)}
                        className="w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                      />
                      {editError ? <FormAlert message={editError} /> : null}
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={mutations.updateComment.isPending}
                          onClick={() => void handleEdit(comment)}
                        >
                          {mutations.updateComment.isPending
                            ? t("commentSaving")
                            : t("commentSave")}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          {t("cancel")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {comment.body}
                    </p>
                  )}

                  {canManage && editingId !== comment.id ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground"
                        onClick={() => startEditing(comment)}
                      >
                        <Pencil aria-hidden="true" />
                        {t("commentEdit")}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-danger"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(comment);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        {t("commentDelete")}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {canComment ? (
        <form
          className="space-y-2 border-t border-border pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
        >
          {mentions.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5" aria-label={t("commentMentionsSelected")}>
              {mentions.map((userId) => {
                const member = memberById.get(userId);

                if (!member) {
                  return null;
                }

                return (
                  <li
                    key={userId}
                    className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs"
                  >
                    @{memberName(member)}
                    <button
                      type="button"
                      aria-label={t("commentMentionRemove", { name: memberName(member) })}
                      onClick={() =>
                        setMentions((current) => current.filter((entry) => entry !== userId))
                      }
                      className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          <label htmlFor="comment-composer" className="sr-only">
            {t("commentPlaceholder")}
          </label>
          <textarea
            ref={(element) => {
              textareaRef.current = element;
              composerRef.current = element;
            }}
            id="comment-composer"
            value={body}
            rows={3}
            maxLength={10000}
            placeholder={t("commentPlaceholder")}
            aria-describedby="comment-mention-hint"
            aria-autocomplete="list"
            aria-controls={mentionState ? listId : undefined}
            onChange={(event) => {
              setBody(event.target.value);
              updateMention(event.target.value, event.target.selectionStart);
            }}
            onClick={(event) => updateMention(body, event.currentTarget.selectionStart)}
            onKeyDown={handleComposerKeyDown}
            disabled={mutations.createComment.isPending}
            className="w-full resize-y rounded-md border border-input bg-card px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <p id="comment-mention-hint" className="text-xs text-muted-foreground">
            {t("commentMentionHint")}
          </p>

          {mentionState && mentionMembers.length > 0 ? (
            <ul
              id={listId}
              role="listbox"
              aria-label={t("commentMentionListLabel")}
              className="max-h-48 overflow-y-auto rounded-md border border-border bg-card py-1 shadow-soft"
            >
              {mentionMembers.map((member, index) => (
                <li
                  key={member.userId}
                  role="option"
                  aria-selected={index === activeMention}
                  className={cn(
                    "cursor-pointer px-3 py-1.5 text-sm",
                    index === activeMention ? "bg-accent" : "hover:bg-muted",
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectMention(member)}
                >
                  <span className="font-medium">{memberName(member)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{member.email}</span>
                </li>
              ))}
            </ul>
          ) : mentionState ? (
            <p className="text-xs text-muted-foreground">{t("commentMentionNoResults")}</p>
          ) : null}

          {composerError ? <FormAlert message={composerError} /> : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={body.trim().length === 0 || mutations.createComment.isPending}
            >
              <Send aria-hidden="true" />
              {mutations.createComment.isPending ? t("commentSending") : t("commentSubmit")}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-muted-foreground">{t("commentReadOnly")}</p>
      )}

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
            <DialogTitle>{t("commentDeleteTitle")}</DialogTitle>
            <DialogDescription>{t("commentDeleteDescription")}</DialogDescription>
          </DialogHeader>
          {deleteError ? <FormAlert message={deleteError} /> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={mutations.deleteComment.isPending}
              onClick={() => void handleDelete()}
            >
              {mutations.deleteComment.isPending ? t("commentDeleting") : t("commentDeleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
