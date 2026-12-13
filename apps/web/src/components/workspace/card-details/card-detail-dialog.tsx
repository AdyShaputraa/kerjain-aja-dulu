"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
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
  useBoardLabels,
  useCardDetail,
  useCardDetailMutations,
} from "@/lib/board/use-card-details";
import { cn } from "@/lib/utils";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

import { AssigneePicker } from "./assignee-picker";
import { ActivityTimeline } from "./activity-timeline";
import { AttachmentSection } from "./attachment-section";
import { ChecklistSection } from "./checklist-section";
import { CommentThread } from "./comment-thread";
import { CustomFieldSection } from "./custom-field-section";
import { DueDatePicker } from "./due-date-picker";
import { LabelPicker } from "./label-picker";
import { MarkdownEditor } from "./markdown-editor";
import { SubtaskSection } from "./subtask-section";

import type { CardType, ProjectAccessMember } from "@/lib/api/workspace";
import type { ReactNode } from "react";

interface CardDetailDialogProps {
  cardId: string;
  boardId: string;
  projectId?: string;
  canEdit: boolean;
  members: ProjectAccessMember[];
  open: boolean;
  onOpenChange(open: boolean): void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function CardDetailDialog({
  cardId,
  boardId,
  projectId,
  canEdit,
  members,
  open,
  onOpenChange,
}: CardDetailDialogProps) {
  const t = useTranslations("CardDetail");
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const detail = useCardDetail(organizationId, cardId, open);
  const labelsQuery = useBoardLabels(organizationId, boardId);
  const mutations = useCardDetailMutations(organizationId, boardId, cardId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [baseline, setBaseline] = useState({ title: "", description: "" });
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const card = detail.card;
  const currentUser = sessionQuery.data?.session.user;
  const selfMember = members.find((member) => member.userId === currentUser?.id);
  const role = selfMember?.effectiveRole ?? sessionQuery.data?.membership.role;
  const canModerate = role === "owner" || role === "admin";

  useEffect(() => {
    if (!open || !card) {
      return;
    }

    const initialDescription = card.description ?? "";

    setTitle(card.title);
    setDescription(initialDescription);
    setBaseline({ title: card.title, description: initialDescription });
    setError(null);
  }, [open, card?.id]);

  const normalizedTitle = title.trim();
  const normalizedDescription = description.trim();
  const dirty =
    canEdit &&
    card !== undefined &&
    (normalizedTitle !== baseline.title || normalizedDescription !== baseline.description);

  function handleOpenChange(next: boolean): void {
    if (!next && dirty) {
      setConfirmOpen(true);
      return;
    }

    if (!next) {
      setConfirmOpen(false);
      setTitle(baseline.title);
      setDescription(baseline.description);
    }

    onOpenChange(next);
  }

  function discardChanges(): void {
    setConfirmOpen(false);
    setTitle(baseline.title);
    setDescription(baseline.description);
    setError(null);
    onOpenChange(false);
  }

  async function handleSave(): Promise<void> {
    if (normalizedTitle.length === 0) {
      setError(t("titleRequired"));
      return;
    }

    setError(null);

    try {
      await mutations.updateCard.mutateAsync({
        title: normalizedTitle,
        description: normalizedDescription.length > 0 ? normalizedDescription : null,
      });
      setTitle(normalizedTitle);
      setDescription(normalizedDescription);
      setBaseline({ title: normalizedTitle, description: normalizedDescription });
      toast.success(t("saved"));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleAssignees(userIds: string[]): Promise<void> {
    try {
      await mutations.setAssignees.mutateAsync(userIds);
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  async function handleDueDate(dueDate: string | null): Promise<void> {
    try {
      await mutations.updateCard.mutateAsync({ dueDate });
      toast.success(t("dueDateUpdated"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  async function handleType(type: CardType): Promise<void> {
    try {
      await mutations.updateCard.mutateAsync({ type });
      toast.success(t("typeUpdated"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="h-[100dvh] w-screen max-w-none overflow-y-auto rounded-none p-0 sm:h-auto sm:max-h-[92dvh] sm:w-[calc(100vw-2rem)] sm:max-w-5xl sm:rounded-lg">
          <DialogTitle className="sr-only">{t("dialogTitle")}</DialogTitle>
          <DialogDescription className="sr-only">{t("dialogDescription")}</DialogDescription>

          <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
            {detail.isLoading ? (
              <LoadingState label={t("loading")} rows={6} />
            ) : detail.isError ? (
              <ErrorState
                title={t("errorTitle")}
                description={t("errorDescription")}
                retryLabel={t("retry")}
                onRetry={() => void detail.refetch()}
              />
            ) : card ? (
              <div className="space-y-6">
                <div className="space-y-2 pr-8">
                  <label
                    htmlFor="card-detail-title"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    {t("titleLabel")}
                  </label>
                  <input
                    id="card-detail-title"
                    value={title}
                    readOnly={!canEdit}
                    maxLength={200}
                    onChange={(event) => setTitle(event.target.value)}
                    aria-invalid={normalizedTitle.length === 0}
                    className="flex h-11 w-full rounded-md border border-transparent bg-transparent px-2 text-xl font-semibold tracking-tight outline-none transition-colors focus-visible:border-ring focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/40 read-only:cursor-default"
                  />
                  {!canEdit ? (
                    <p className="text-xs text-muted-foreground">{t("readOnlyNotice")}</p>
                  ) : null}
                  {card.isSubtask ? (
                    <p className="text-xs text-muted-foreground">{t("subtaskOnlyOneLevel")}</p>
                  ) : null}
                </div>

                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
                  <div className="min-w-0 space-y-6">
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold">{t("descriptionLabel")}</h3>
                      <MarkdownEditor
                        value={description}
                        onChange={setDescription}
                        readOnly={!canEdit}
                        maxLength={20000}
                      />
                    </div>

                    <Section title={t("commentsHeading")}>
                      {currentUser ? (
                        <CommentThread
                          cardId={card.id}
                          currentUser={{
                            id: currentUser.id,
                            name: currentUser.name,
                            email: currentUser.email,
                          }}
                          canComment={canEdit}
                          canModerate={canModerate}
                          members={members}
                        />
                      ) : null}
                    </Section>

                    <Section title={t("checklistHeading")}>
                      <ChecklistSection
                        items={card.checklistItems}
                        readOnly={!canEdit}
                        mutations={mutations}
                      />
                    </Section>

                    <Section title={t("subtasksHeading")}>
                      {card.isSubtask ? (
                        <p className="text-sm text-muted-foreground">{t("subtaskOnlyOneLevel")}</p>
                      ) : (
                        <SubtaskSection
                          subtasks={card.subtasks}
                          members={members}
                          readOnly={!canEdit}
                          mutations={mutations}
                        />
                      )}
                    </Section>
                  </div>

                  <aside className="space-y-5">
                    <Section title={t("assigneesHeading")}>
                      <AssigneePicker
                        members={members}
                        selected={card.assignees}
                        readOnly={!canEdit}
                        pending={mutations.setAssignees.isPending}
                        onChange={(userIds) => void handleAssignees(userIds)}
                      />
                    </Section>

                    <Section title={t("labelsHeading")}>
                      <LabelPicker
                        labels={labelsQuery.labels}
                        selected={card.labels}
                        readOnly={!canEdit}
                        mutations={mutations}
                      />
                    </Section>

                    <Section title={t("typeHeading")}>
                      <select
                        aria-label={t("typeHeading")}
                        value={card.type ?? "task"}
                        disabled={!canEdit || mutations.updateCard.isPending}
                        onChange={(event) => void handleType(event.target.value as CardType)}
                        className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      >
                        <option value="task">{t("cardTypes.task")}</option>
                        <option value="bug">{t("cardTypes.bug")}</option>
                        <option value="story">{t("cardTypes.story")}</option>
                      </select>
                    </Section>

                    <Section title={t("customFieldsHeading")}>
                      <CustomFieldSection
                        fields={card.customFields}
                        readOnly={!canEdit}
                        mutations={mutations}
                        projectId={projectId}
                        canManage={canModerate}
                      />
                    </Section>

                    <Section title={t("dueDateHeading")}>
                      <DueDatePicker
                        dueDate={card.dueDate}
                        readOnly={!canEdit}
                        pending={mutations.updateCard.isPending}
                        onChange={(dueDate) => void handleDueDate(dueDate)}
                      />
                    </Section>

                    <Section title={t("attachmentsHeading")}>
                      {currentUser ? (
                        <AttachmentSection
                          cardId={card.id}
                          canEdit={canEdit}
                          canModerate={canModerate}
                          currentUserId={currentUser.id}
                        />
                      ) : null}
                    </Section>

                    <Section title={t("activityHeading")}>
                      <ActivityTimeline cardId={card.id} />
                    </Section>

                    <p className="text-xs text-muted-foreground">
                      {t("updatedAt", {
                        date: new Intl.DateTimeFormat(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(new Date(card.updatedAt)),
                      })}
                    </p>
                  </aside>
                </div>

                {error ? (
                  <p role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                ) : null}

                {canEdit ? (
                  <div className="sticky bottom-0 -mx-5 flex flex-col-reverse gap-2 border-t border-border bg-card px-5 py-3 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
                    <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                      {t("cancel")}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => void handleSave()}
                      disabled={!dirty || mutations.updateCard.isPending}
                      className={cn(!dirty && "opacity-60")}
                    >
                      {mutations.updateCard.isPending ? t("saving") : t("save")}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <ErrorState
                title={t("errorTitle")}
                description={t("errorDescription")}
                retryLabel={t("retry")}
                onRetry={() => void detail.refetch()}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("discardTitle")}</DialogTitle>
            <DialogDescription>{t("discardDescription")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
              {t("keepEditing")}
            </Button>
            <Button type="button" variant="destructive" onClick={discardChanges}>
              {t("discard")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
