"use client";

import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { moveBounds } from "@/lib/board/board-state";
import { cn } from "@/lib/utils";

import type { CardDetailMutations } from "@/lib/board/use-card-details";
import type { ChecklistItem } from "@/lib/api/workspace";

interface ChecklistSectionProps {
  items: ChecklistItem[];
  readOnly: boolean;
  mutations: CardDetailMutations;
}

export function ChecklistSection({ items, readOnly, mutations }: ChecklistSectionProps) {
  const t = useTranslations("CardDetail");
  const inputId = useId();
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const done = items.filter((item) => item.completedAt !== null).length;
  const percent = items.length === 0 ? 0 : Math.round((done / items.length) * 100);

  async function handleAdd(): Promise<void> {
    const value = content.trim();

    if (value.length === 0) {
      return;
    }

    setError(null);

    try {
      await mutations.createChecklistItem.mutateAsync({ content: value });
      setContent("");
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleToggle(item: ChecklistItem): Promise<void> {
    setError(null);

    try {
      await mutations.updateChecklistItem.mutateAsync({
        itemId: item.id,
        values: { completed: item.completedAt === null },
      });
      toast.success(item.completedAt === null ? t("checklistCompleted") : t("checklistReopened"));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleMove(index: number, direction: -1 | 1): Promise<void> {
    const item = items[index];

    if (!item) {
      return;
    }

    setError(null);

    try {
      const bounds = moveBounds(items, index + direction, item.id);

      await mutations.moveChecklistItem.mutateAsync({
        itemId: item.id,
        beforeId: bounds.beforeId,
        afterId: bounds.afterId,
      });
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleDelete(item: ChecklistItem): Promise<void> {
    setError(null);

    try {
      await mutations.deleteChecklistItem.mutateAsync(item.id);
      toast.success(t("checklistDeleted"));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>{t("checklistProgress", { done, total: items.length })}</span>
          <span>{percent}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            role="progressbar"
            aria-label={t("checklistProgressLabel")}
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-valuenow={done}
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("checklistEmpty")}</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item, index) => (
            <li key={item.id} className="group flex items-center gap-2 rounded-md px-1 py-1">
              <input
                type="checkbox"
                checked={item.completedAt !== null}
                disabled={readOnly || mutations.updateChecklistItem.isPending}
                onChange={() => void handleToggle(item)}
                aria-label={t("checklistItemLabel", { content: item.content })}
                className="size-3.5 shrink-0 rounded border-input accent-primary"
              />
              <span
                className={cn(
                  "min-w-0 flex-1 text-sm break-words",
                  item.completedAt !== null && "text-muted-foreground line-through",
                )}
              >
                {item.content}
              </span>
              {readOnly ? null : (
                <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    aria-label={t("checklistMoveUp", { content: item.content })}
                    disabled={index === 0 || mutations.moveChecklistItem.isPending}
                    onClick={() => void handleMove(index, -1)}
                  >
                    <ChevronUp aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    aria-label={t("checklistMoveDown", { content: item.content })}
                    disabled={index === items.length - 1 || mutations.moveChecklistItem.isPending}
                    onClick={() => void handleMove(index, 1)}
                  >
                    <ChevronDown aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-danger"
                    aria-label={t("checklistDelete", { content: item.content })}
                    disabled={mutations.deleteChecklistItem.isPending}
                    onClick={() => void handleDelete(item)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {readOnly ? null : (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void handleAdd();
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            {t("checklistAddLabel")}
          </label>
          <input
            id={inputId}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={200}
            placeholder={t("checklistAddPlaceholder")}
            className="flex h-8 flex-1 rounded-md border border-input bg-card px-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={content.trim().length === 0 || mutations.createChecklistItem.isPending}
          >
            <Plus aria-hidden="true" />
            {t("checklistAdd")}
          </Button>
        </form>
      )}

      {error ? <FormAlert message={error} /> : null}
    </div>
  );
}
