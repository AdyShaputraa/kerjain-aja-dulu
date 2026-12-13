"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { CardDetailDialog } from "@/components/workspace/card-details/card-detail-dialog";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { cardsByList, moveBounds } from "@/lib/board/board-state";
import { cn } from "@/lib/utils";

import { AddListForm } from "./add-list-form";
import { KeyboardShortcutsDialog } from "./keyboard-shortcuts-dialog";
import { ListColumn } from "./list-column";

import type { BoardMutations } from "@/lib/board/use-board";
import type { BoardSnapshot, ProjectAccessMember, WorkspaceCard } from "@/lib/api/workspace";
import type { DragEndEvent, DragStartEvent, UniqueIdentifier } from "@dnd-kit/core";
import type { KeyboardEvent } from "react";

interface BoardCanvasProps {
  snapshot: BoardSnapshot;
  canEdit: boolean;
  mutations: BoardMutations;
  members?: ProjectAccessMember[];
}

interface ActiveDrag {
  type: "card" | "list";
  label: string;
}

interface MoveMode {
  cardId: string;
  sourceListId: string;
  targetListId: string;
  index: number;
}

function entityId(identifier: UniqueIdentifier): string {
  return String(identifier).replace(/^(card|list):/, "");
}

function focusCard(cardId: string): void {
  document.querySelector<HTMLElement>(`[data-card-id="${cardId}"]`)?.focus();
}

function BoardCanvas({ snapshot, canEdit, mutations, members = [] }: BoardCanvasProps) {
  const t = useTranslations("BoardCanvas");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [tabbableCardId, setTabbableCardId] = useState<string | null>(null);
  const [moveMode, setMoveMode] = useState<MoveMode | null>(null);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const grouped = cardsByList(snapshot);
  const allCards = snapshot.lists.flatMap((list) => grouped.get(list.id) ?? []);
  const effectiveTabbable =
    tabbableCardId && allCards.some((card) => card.id === tabbableCardId)
      ? tabbableCardId
      : (allCards[0]?.id ?? null);

  function listName(listId: string): string {
    return snapshot.lists.find((list) => list.id === listId)?.name ?? "";
  }

  function announce(message: string): void {
    setAnnouncement("");
    window.requestAnimationFrame(() => setAnnouncement(message));
  }

  async function commitCardMove(
    cardId: string,
    targetListId: string,
    beforeId: string | null,
    afterId: string | null,
  ): Promise<void> {
    const card = snapshot.cards.find((entry) => entry.id === cardId);

    if (!card) {
      return;
    }

    try {
      await mutations.moveCard.mutateAsync({ cardId, listId: targetListId, beforeId, afterId });
      const message = t("cardMoved", { title: card.title, list: listName(targetListId) });

      announce(message);
      toast.success(message);
    } catch (cause) {
      const message = t("moveFailed", { title: card.title });

      announce(message);
      toast.error(`${message} ${workspaceErrorMessage(cause, t)}`);
    }
  }

  async function commitListMove(
    listId: string,
    beforeId: string | null,
    afterId: string | null,
  ): Promise<void> {
    const list = snapshot.lists.find((entry) => entry.id === listId);

    if (!list) {
      return;
    }

    try {
      await mutations.moveList.mutateAsync({ listId, beforeId, afterId });
      const message = t("listMoved", { name: list.name });

      announce(message);
      toast.success(message);
    } catch (cause) {
      const message = t("moveListFailed", { name: list.name });

      announce(message);
      toast.error(`${message} ${workspaceErrorMessage(cause, t)}`);
    }
  }

  function handleDragStart(event: DragStartEvent): void {
    const type = event.active.data.current?.["type"];
    const card = event.active.data.current?.["card"] as WorkspaceCard | undefined;
    const list = event.active.data.current?.["list"] as { name?: string } | undefined;

    if (type === "card" && card) {
      setActiveDrag({ type: "card", label: card.title });
      announce(t("draggingCard", { title: card.title }));
    } else if (type === "list") {
      setActiveDrag({ type: "list", label: list?.name ?? "" });
      announce(t("draggingList", { name: list?.name ?? "" }));
    }
  }

  async function handleDragEnd(event: DragEndEvent): Promise<void> {
    const { active, over } = event;

    setActiveDrag(null);

    if (!over) {
      announce(t("moveCancelled"));
      return;
    }

    const type = active.data.current?.["type"];

    if (type === "card") {
      const card = active.data.current?.["card"] as WorkspaceCard | undefined;

      if (!card || String(over.id) === String(active.id)) {
        return;
      }

      const overType = over.data.current?.["type"];
      let targetListId: string | null = null;
      let index = 0;

      if (overType === "card") {
        const overCard = over.data.current?.["card"] as WorkspaceCard;
        const targetCards = (grouped.get(overCard.listId) ?? []).filter(
          (entry) => entry.id !== card.id,
        );
        const overIndex = targetCards.findIndex((entry) => entry.id === overCard.id);
        const translated = active.rect.current.translated;
        const pointerAfter =
          translated !== null &&
          translated.top + translated.height / 2 > over.rect.top + over.rect.height / 2;

        targetListId = overCard.listId;
        index = (overIndex < 0 ? targetCards.length : overIndex) + (pointerAfter ? 1 : 0);
      } else if (overType === "list-drop") {
        targetListId = String(over.data.current?.["listId"]);
        index = (grouped.get(targetListId) ?? []).filter((entry) => entry.id !== card.id).length;
      } else if (overType === "list") {
        const overList = over.data.current?.["list"] as { id: string };
        targetListId = overList.id;
        index = (grouped.get(targetListId) ?? []).filter((entry) => entry.id !== card.id).length;
      }

      if (!targetListId) {
        return;
      }

      const targetCards = (grouped.get(targetListId) ?? []).filter((entry) => entry.id !== card.id);
      const bounds = moveBounds(targetCards, index);
      const sourceCards = (grouped.get(card.listId) ?? []).filter((entry) => entry.id !== card.id);
      const currentBounds = moveBounds(
        sourceCards,
        (grouped.get(card.listId) ?? []).findIndex((entry) => entry.id === card.id),
      );

      if (
        targetListId === card.listId &&
        bounds.beforeId === currentBounds.beforeId &&
        bounds.afterId === currentBounds.afterId
      ) {
        return;
      }

      await commitCardMove(card.id, targetListId, bounds.beforeId, bounds.afterId);
      return;
    }

    if (type === "list" && over.data.current?.["type"] === "list") {
      const overList = over.data.current?.["list"] as { id: string };

      if (overList.id === entityId(active.id)) {
        return;
      }

      const remaining = snapshot.lists.filter((list) => list.id !== entityId(active.id));
      const overIndex = remaining.findIndex((list) => list.id === overList.id);
      const translated = active.rect.current.translated;
      const pointerAfter =
        translated !== null &&
        translated.left + translated.width / 2 > over.rect.left + over.rect.width / 2;
      const index = (overIndex < 0 ? remaining.length : overIndex) + (pointerAfter ? 1 : 0);
      const bounds = moveBounds(remaining, index);
      const currentBounds = moveBounds(
        remaining,
        snapshot.lists.findIndex((list) => list.id === entityId(active.id)),
      );

      if (bounds.beforeId === currentBounds.beforeId && bounds.afterId === currentBounds.afterId) {
        return;
      }

      await commitListMove(entityId(active.id), bounds.beforeId, bounds.afterId);
    }
  }

  function navigateCard(card: WorkspaceCard, direction: "up" | "down" | "left" | "right"): void {
    const listCards = grouped.get(card.listId) ?? [];
    const listIndex = snapshot.lists.findIndex((list) => list.id === card.listId);
    const cardIndex = listCards.findIndex((entry) => entry.id === card.id);

    if (direction === "up" || direction === "down") {
      const nextIndex = direction === "up" ? cardIndex - 1 : cardIndex + 1;
      const next = listCards[nextIndex];

      if (next) {
        setTabbableCardId(next.id);
        focusCard(next.id);
      }

      return;
    }

    const nextListIndex = direction === "left" ? listIndex - 1 : listIndex + 1;
    const nextList = snapshot.lists[nextListIndex];

    if (!nextList) {
      return;
    }

    const nextCards = grouped.get(nextList.id) ?? [];
    const next = nextCards[Math.min(cardIndex, nextCards.length - 1)];

    if (next) {
      setTabbableCardId(next.id);
      focusCard(next.id);
    }
  }

  function startMoveMode(card: WorkspaceCard): void {
    const listCards = (grouped.get(card.listId) ?? []).filter((entry) => entry.id !== card.id);
    const index = (grouped.get(card.listId) ?? []).findIndex((entry) => entry.id === card.id);

    setMoveMode({
      cardId: card.id,
      sourceListId: card.listId,
      targetListId: card.listId,
      index: Math.min(index, listCards.length),
    });
    announce(t("moveModeStarted", { title: card.title, list: listName(card.listId) }));
  }

  function updateMoveMode(direction: "up" | "down" | "left" | "right"): void {
    if (!moveMode) {
      return;
    }

    const targetCards = (grouped.get(moveMode.targetListId) ?? []).filter(
      (entry) => entry.id !== moveMode.cardId,
    );
    const listIndex = snapshot.lists.findIndex((list) => list.id === moveMode.targetListId);

    if (direction === "left" || direction === "right") {
      const nextList = snapshot.lists[listIndex + (direction === "left" ? -1 : 1)];

      if (!nextList) {
        return;
      }

      const nextCards = (grouped.get(nextList.id) ?? []).filter(
        (entry) => entry.id !== moveMode.cardId,
      );
      const next = {
        ...moveMode,
        targetListId: nextList.id,
        index: Math.min(moveMode.index, nextCards.length),
      };

      setMoveMode(next);
      announce(t("moveModeTarget", { list: nextList.name, position: next.index + 1 }));
      return;
    }

    const nextIndex =
      direction === "up"
        ? Math.max(0, moveMode.index - 1)
        : Math.min(targetCards.length, moveMode.index + 1);

    setMoveMode({ ...moveMode, index: nextIndex });
    announce(
      t("moveModeTarget", {
        list: listName(moveMode.targetListId),
        position: nextIndex + 1,
      }),
    );
  }

  function handleBoardKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.defaultPrevented || activeDrag !== null) {
      return;
    }

    const target = event.target as HTMLElement;
    const cardElement = target.closest<HTMLElement>("[data-card-id]");

    if (!cardElement) {
      return;
    }

    const cardId = cardElement.dataset["cardId"];

    if (!cardId) {
      return;
    }

    const card = snapshot.cards.find((entry) => entry.id === cardId);

    if (!card) {
      return;
    }

    if (moveMode) {
      event.stopPropagation();

      if (event.key === "Escape") {
        event.preventDefault();
        setMoveMode(null);
        announce(t("moveCancelled"));
        focusCard(cardId);
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        const targetCards = (grouped.get(moveMode.targetListId) ?? []).filter(
          (entry) => entry.id !== moveMode.cardId,
        );
        const bounds = moveBounds(targetCards, moveMode.index);

        setMoveMode(null);
        void commitCardMove(
          moveMode.cardId,
          moveMode.targetListId,
          bounds.beforeId,
          bounds.afterId,
        );
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        updateMoveMode("up");
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        updateMoveMode("down");
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        updateMoveMode("left");
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        updateMoveMode("right");
      }

      return;
    }

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      navigateCard(card, event.key === "ArrowUp" ? "up" : "down");
      return;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      navigateCard(card, event.key === "ArrowLeft" ? "left" : "right");
      return;
    }

    if ((event.key === "m" || event.key === "M") && canEdit && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      startMoveMode(card);
    }
  }

  const moveModeCard = moveMode
    ? snapshot.cards.find((card) => card.id === moveMode.cardId)
    : undefined;

  return (
    <div className="space-y-3">
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {t("totalCards", { count: snapshot.cards.length })}
        </p>
        <KeyboardShortcutsDialog />
      </div>

      {moveMode && moveModeCard ? (
        <div
          role="status"
          className="rounded-md border border-ring/60 bg-accent px-3 py-2 text-sm text-accent-foreground"
        >
          {t("moveModeBanner", {
            title: moveModeCard.title,
            list: listName(moveMode.targetListId),
            position: moveMode.index + 1,
          })}
        </div>
      ) : null}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        accessibility={{
          screenReaderInstructions: { draggable: t("dndInstructions") },
        }}
        onDragStart={handleDragStart}
        onDragCancel={() => {
          setActiveDrag(null);
          announce(t("moveCancelled"));
        }}
        onDragEnd={(event) => void handleDragEnd(event)}
      >
        <div
          role="region"
          aria-label={t("regionLabel")}
          tabIndex={-1}
          onKeyDownCapture={handleBoardKeyDown}
          className="flex gap-4 overflow-x-auto pb-4"
        >
          <SortableContext
            items={snapshot.lists.map((list) => `list:${list.id}`)}
            strategy={horizontalListSortingStrategy}
          >
            {snapshot.lists.map((list) => (
              <ListColumn
                key={list.id}
                list={list}
                cards={grouped.get(list.id) ?? []}
                canEdit={canEdit}
                mutations={mutations}
                tabbableCardId={effectiveTabbable}
                isMoveTarget={moveMode?.targetListId === list.id}
                onFocusCard={setTabbableCardId}
                onOpenCard={setOpenCardId}
              />
            ))}
          </SortableContext>

          {canEdit ? (
            <AddListForm
              onCreate={async (name) => {
                await mutations.createList.mutateAsync({ name });
                toast.success(t("listCreated", { name }));
                announce(t("listCreated", { name }));
              }}
            />
          ) : null}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeDrag ? (
            <div
              className={cn(
                "max-w-xs rounded-md border border-border bg-card p-3 text-sm font-medium shadow-soft",
                activeDrag.type === "list" && "w-72",
              )}
            >
              {activeDrag.label}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {openCardId ? (
        <CardDetailDialog
          cardId={openCardId}
          boardId={snapshot.board.id}
          projectId={snapshot.board.projectId}
          canEdit={canEdit}
          members={members}
          open
          onOpenChange={(next) => {
            if (!next) {
              setOpenCardId(null);
            }
          }}
        />
      ) : null}
    </div>
  );
}

export { BoardCanvas };
