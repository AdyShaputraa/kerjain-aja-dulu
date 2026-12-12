"use client";

import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useDroppable } from "@dnd-kit/core";
import { GripVertical, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { ArchiveDialog } from "@/components/workspace/archive-dialog";
import { cn } from "@/lib/utils";

import { AddCardForm } from "./add-card-form";
import { CardTile } from "./card-tile";

import type { BoardMutations } from "@/lib/board/use-board";
import type { WorkspaceCard, WorkspaceList } from "@/lib/api/workspace";

interface ListColumnProps {
  list: WorkspaceList;
  cards: WorkspaceCard[];
  canEdit: boolean;
  mutations: BoardMutations;
  tabbableCardId: string | null;
  isMoveTarget: boolean;
  onFocusCard(cardId: string): void;
  onOpenCard(cardId: string): void;
}

function ListColumn({
  list,
  cards,
  canEdit,
  mutations,
  tabbableCardId,
  isMoveTarget,
  onFocusCard,
  onOpenCard,
}: ListColumnProps) {
  const t = useTranslations("BoardCanvas");
  const [renameOpen, setRenameOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [name, setName] = useState(list.name);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const sortable = useSortable({
    id: `list:${list.id}`,
    data: { type: "list", list },
    disabled: !canEdit,
  });
  const droppable = useDroppable({
    id: `list-drop:${list.id}`,
    data: { type: "list-drop", listId: list.id },
  });
  const style = {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
  };

  async function handleRename(): Promise<void> {
    const trimmed = name.trim();

    if (trimmed.length === 0) {
      setError(t("errors.listNameRequired"));
      return;
    }

    setError(null);

    try {
      await mutations.updateList.mutateAsync({ listId: list.id, name: trimmed });
      setRenameOpen(false);
      toast.success(t("listRenamed", { name: trimmed }));
      setAnnouncement(t("listRenamed", { name: trimmed }));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleArchive(): Promise<void> {
    setError(null);

    try {
      await mutations.archiveList.mutateAsync({ listId: list.id });
      setArchiveOpen(false);
      toast.success(t("listArchived", { name: list.name }));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  return (
    <>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <section
        ref={sortable.setNodeRef}
        style={style}
        data-list-id={list.id}
        className={cn(
          "flex h-fit max-h-[calc(100dvh-13rem)] w-72 shrink-0 flex-col rounded-lg border border-border bg-muted/40 shadow-soft",
          sortable.isDragging && "opacity-50",
        )}
        aria-labelledby={`list-heading-${list.id}`}
      >
        <header className="flex items-center gap-1.5 border-b border-border/60 px-3 py-2">
          {canEdit ? (
            <button
              type="button"
              className="min-h-11 min-w-11 cursor-grab rounded-sm p-2.5 text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing sm:min-h-0 sm:min-w-0 sm:p-1"
              {...sortable.attributes}
              {...sortable.listeners}
              aria-label={t("dragList", { name: list.name })}
            >
              <GripVertical className="size-4" aria-hidden="true" />
            </button>
          ) : null}
          <h2
            id={`list-heading-${list.id}`}
            className="min-w-0 flex-1 truncate text-sm font-semibold"
          >
            {list.name}
          </h2>
          <span
            className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground"
            aria-label={t("cardCount", { count: cards.length })}
          >
            {cards.length}
          </span>
          {canEdit ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground sm:size-7"
                  aria-label={t("listActions", { name: list.name })}
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() => {
                    setName(list.name);
                    setError(null);
                    setRenameOpen(true);
                  }}
                >
                  <Pencil aria-hidden="true" />
                  {t("renameList")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    setError(null);
                    setArchiveOpen(true);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                  {t("archiveList")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </header>

        <div
          ref={droppable.setNodeRef}
          className={cn(
            "flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto p-2 transition-shadow",
            droppable.isOver && "bg-accent/40",
            isMoveTarget && "ring-2 ring-ring ring-inset",
          )}
        >
          <SortableContext
            items={cards.map((card) => `card:${card.id}`)}
            strategy={verticalListSortingStrategy}
          >
            {cards.map((card) => (
              <CardTile
                key={card.id}
                card={card}
                canEdit={canEdit}
                tabbable={card.id === tabbableCardId}
                mutations={mutations}
                onFocusCard={onFocusCard}
                onOpenCard={onOpenCard}
              />
            ))}
          </SortableContext>

          {cards.length === 0 ? (
            <p className="px-1 py-3 text-center text-xs text-muted-foreground">{t("noCards")}</p>
          ) : null}

          {canEdit ? (
            <AddCardForm
              listId={list.id}
              listName={list.name}
              onCreate={async (title) => {
                await mutations.createCard.mutateAsync({ listId: list.id, title });
                toast.success(t("cardCreated", { title }));
                setAnnouncement(t("cardCreated", { title }));
              }}
            />
          ) : null}
        </div>
      </section>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("renameListTitle")}</DialogTitle>
            <DialogDescription>{t("renameListDescription")}</DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void handleRename();
            }}
          >
            <label htmlFor={`rename-list-${list.id}`} className="text-sm font-medium">
              {t("listName")}
            </label>
            <Input
              id={`rename-list-${list.id}`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              disabled={mutations.updateList.isPending}
            />
            {error ? <FormAlert message={error} /> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenameOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={mutations.updateList.isPending}>
                {mutations.updateList.isPending ? t("savingList") : t("saveList")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ArchiveDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={t("archiveListTitle")}
        description={t("archiveListDescription", { name: list.name })}
        confirmLabel={t("archiveList")}
        pendingLabel={t("archivingList")}
        pending={mutations.archiveList.isPending}
        error={error}
        onConfirm={handleArchive}
      />
    </>
  );
}

export { ListColumn };
