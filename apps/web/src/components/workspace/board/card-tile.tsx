"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, Maximize2, MoreHorizontal, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { CardTypeBadge } from "@/components/workspace/cards/card-type-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { ArchiveDialog } from "@/components/workspace/archive-dialog";
import { cn } from "@/lib/utils";

import type { BoardMutations } from "@/lib/board/use-board";
import type { WorkspaceCard } from "@/lib/api/workspace";

interface CardTileProps {
  card: WorkspaceCard;
  canEdit: boolean;
  tabbable: boolean;
  mutations: BoardMutations;
  onFocusCard(cardId: string): void;
  onOpenCard(cardId: string): void;
}

function CardTile({ card, canEdit, tabbable, mutations, onFocusCard, onOpenCard }: CardTileProps) {
  const t = useTranslations("BoardCanvas");
  const format = useFormatter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `card:${card.id}`,
    data: { type: "card", card },
    disabled: !canEdit,
  });
  const dueDate = card.dueDate ? new Date(card.dueDate) : null;
  const overdue = dueDate !== null && dueDate.getTime() < Date.now();
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  async function handleDelete(): Promise<void> {
    setError(null);

    try {
      await mutations.deleteCard.mutateAsync({ cardId: card.id });
      setDeleteOpen(false);
      toast.success(t("cardDeleted", { title: card.title }));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  return (
    <>
      <div
        ref={setNodeRef}
        style={style}
        data-card-id={card.id}
        data-list-id={card.listId}
        className={cn(
          "group rounded-md border border-border bg-card p-3 shadow-sm outline-none transition-colors",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          isDragging && "opacity-50",
          canEdit && "cursor-grab active:cursor-grabbing",
        )}
        {...attributes}
        {...listeners}
        role="group"
        tabIndex={tabbable ? 0 : -1}
        aria-label={t("cardLabel", { title: card.title })}
        onFocus={() => onFocusCard(card.id)}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTypeBadge type={card.type} />
            <p className="text-sm leading-snug font-medium break-words">{card.title}</p>
          </div>
          <div className="flex shrink-0 items-center">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 text-muted-foreground opacity-100 focus-visible:opacity-100 sm:size-7 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
              aria-label={t("openCard", { title: card.title })}
              onPointerDown={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onOpenCard(card.id);
              }}
            >
              <Maximize2 aria-hidden="true" />
            </Button>
            {canEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0 text-muted-foreground opacity-100 focus-visible:opacity-100 sm:size-7 sm:opacity-0 sm:group-hover:opacity-100"
                    aria-label={t("cardActions", { title: card.title })}
                    onPointerDown={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onOpenCard(card.id)}>
                    <Maximize2 aria-hidden="true" />
                    {t("openCardMenu")}
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                    <Trash2 aria-hidden="true" />
                    {t("deleteCard")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>

        {dueDate ? (
          <p
            className={cn(
              "mt-2 inline-flex items-center gap-1 text-xs",
              overdue ? "font-medium text-danger" : "text-muted-foreground",
            )}
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <span className="sr-only">{overdue ? t("overdue") : t("dueDate")}: </span>
            {format.dateTime(dueDate, { day: "numeric", month: "short" })}
          </p>
        ) : null}
      </div>

      <ArchiveDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("deleteCardTitle")}
        description={t("deleteCardDescription", { title: card.title })}
        confirmLabel={t("deleteCard")}
        pendingLabel={t("deletingCard")}
        pending={mutations.deleteCard.isPending}
        error={error}
        onConfirm={handleDelete}
      />
    </>
  );
}

export { CardTile };
