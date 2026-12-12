"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { cn } from "@/lib/utils";

import type { CardDetailMutations } from "@/lib/board/use-card-details";
import type { CardSubtask, ProjectAccessMember } from "@/lib/api/workspace";

interface SubtaskSectionProps {
  subtasks: CardSubtask[];
  members: ProjectAccessMember[];
  readOnly: boolean;
  mutations: CardDetailMutations;
}

function memberName(member: ProjectAccessMember): string {
  return member.name?.trim() || member.email;
}

export function SubtaskSection({ subtasks, members, readOnly, mutations }: SubtaskSectionProps) {
  const t = useTranslations("CardDetail");
  const inputId = useId();
  const [title, setTitle] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const done = subtasks.filter((subtask) => subtask.completedAt !== null).length;

  async function handleAdd(): Promise<void> {
    const value = title.trim();

    if (value.length === 0) {
      return;
    }

    setError(null);

    try {
      await mutations.createSubtask.mutateAsync({
        title: value,
        assigneeId: assigneeId.length > 0 ? assigneeId : null,
      });
      setTitle("");
      setAssigneeId("");
      toast.success(t("subtaskCreated"));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleToggle(subtask: CardSubtask): Promise<void> {
    setError(null);

    try {
      await mutations.updateSubtask.mutateAsync({
        subtaskId: subtask.id,
        values: { completed: subtask.completedAt === null },
      });
      toast.success(subtask.completedAt === null ? t("subtaskCompleted") : t("subtaskReopened"));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleAssignee(subtask: CardSubtask, userId: string): Promise<void> {
    setError(null);

    try {
      await mutations.updateSubtask.mutateAsync({
        subtaskId: subtask.id,
        values: { assigneeId: userId.length > 0 ? userId : null },
      });
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleDelete(subtask: CardSubtask): Promise<void> {
    setError(null);

    try {
      await mutations.deleteSubtask.mutateAsync(subtask.id);
      toast.success(t("subtaskDeleted"));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {t("subtasksProgress", { done, total: subtasks.length })}
      </p>

      {subtasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("subtasksEmpty")}</p>
      ) : (
        <ul className="space-y-1.5">
          {subtasks.map((subtask) => {
            const assignee = subtask.assignees[0];

            return (
              <li
                key={subtask.id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-border px-2 py-1.5"
              >
                <input
                  type="checkbox"
                  checked={subtask.completedAt !== null}
                  disabled={readOnly || mutations.updateSubtask.isPending}
                  onChange={() => void handleToggle(subtask)}
                  aria-label={t("subtaskLabel", { title: subtask.title })}
                  className="size-3.5 shrink-0 rounded border-input accent-primary"
                />
                <span
                  className={cn(
                    "min-w-0 flex-1 text-sm break-words",
                    subtask.completedAt !== null && "text-muted-foreground line-through",
                  )}
                >
                  {subtask.title}
                </span>
                {readOnly ? (
                  assignee ? (
                    <span className="text-xs text-muted-foreground">
                      {assignee.name ?? assignee.email}
                    </span>
                  ) : null
                ) : (
                  <>
                    <label className="sr-only" htmlFor={`subtask-assignee-${subtask.id}`}>
                      {t("subtaskAssignee", { title: subtask.title })}
                    </label>
                    <select
                      id={`subtask-assignee-${subtask.id}`}
                      value={assignee?.userId ?? ""}
                      disabled={mutations.updateSubtask.isPending}
                      onChange={(event) => void handleAssignee(subtask, event.target.value)}
                      className="h-7 max-w-40 rounded-md border border-input bg-card px-1.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      <option value="">{t("subtaskUnassigned")}</option>
                      {members.map((member) => (
                        <option key={member.userId} value={member.userId}>
                          {memberName(member)}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 text-danger"
                      aria-label={t("subtaskDelete", { title: subtask.title })}
                      disabled={mutations.deleteSubtask.isPending}
                      onClick={() => void handleDelete(subtask)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {readOnly ? null : (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void handleAdd();
          }}
        >
          <div className="flex items-center gap-2">
            <label htmlFor={inputId} className="sr-only">
              {t("subtaskAddLabel")}
            </label>
            <input
              id={inputId}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              placeholder={t("subtaskAddPlaceholder")}
              className="flex h-8 flex-1 rounded-md border border-input bg-card px-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={title.trim().length === 0 || mutations.createSubtask.isPending}
            >
              <Plus aria-hidden="true" />
              {t("subtaskAdd")}
            </Button>
          </div>
          {members.length > 0 ? (
            <div className="flex items-center gap-2">
              <label htmlFor={`${inputId}-assignee`} className="text-xs text-muted-foreground">
                {t("subtaskNewAssignee")}
              </label>
              <select
                id={`${inputId}-assignee`}
                value={assigneeId}
                onChange={(event) => setAssigneeId(event.target.value)}
                className="h-7 max-w-48 flex-1 rounded-md border border-input bg-card px-1.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <option value="">{t("subtaskUnassigned")}</option>
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {memberName(member)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </form>
      )}

      {error ? <FormAlert message={error} /> : null}
    </div>
  );
}
