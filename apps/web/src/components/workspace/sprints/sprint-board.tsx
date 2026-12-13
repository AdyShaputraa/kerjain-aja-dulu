"use client";

import { ListTodo, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { CardDetailDialog } from "@/components/workspace/card-details/card-detail-dialog";

import { CardRow } from "./card-row";

import type { ProjectAccessMember, SprintBoardData } from "@/lib/api/workspace";

interface SprintBoardProps {
  board: SprintBoardData;
  canEdit: boolean;
  members: ProjectAccessMember[];
  onMoveToBacklog(cardId: string): void;
}

function SprintBoard({ board, canEdit, members, onMoveToBacklog }: SprintBoardProps) {
  const t = useTranslations("Sprints");
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [openCardBoardId, setOpenCardBoardId] = useState<string | null>(null);
  const boardNames = new Map(board.boards.map((entry) => [entry.id, entry.name]));
  const cardsByList = new Map(board.lists.map((list) => [list.id, [] as SprintBoardData["cards"]]));

  for (const card of board.cards) {
    cardsByList.get(card.listId)?.push(card);
  }

  if (board.cards.length === 0) {
    return (
      <EmptyState
        icon={ListTodo}
        title={t("boardEmptyTitle")}
        description={t("boardEmptyDescription")}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{t("sprintBoardHeading")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("boardCardCount", { count: board.cards.length })}
        </p>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {board.lists.map((list) => {
          const cards = cardsByList.get(list.id) ?? [];

          return (
            <section
              key={list.id}
              aria-labelledby={`sprint-list-${list.id}`}
              className="w-72 shrink-0 rounded-lg border border-border bg-muted/30 p-3"
            >
              <header className="mb-3 space-y-0.5">
                <h3 id={`sprint-list-${list.id}`} className="text-sm font-semibold">
                  {list.name}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {boardNames.get(list.boardId) ?? ""} · {cards.length}
                </p>
              </header>

              {cards.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                  {t("listEmpty")}
                </p>
              ) : (
                <ul className="space-y-2">
                  {cards.map((card) => (
                    <CardRow
                      key={card.id}
                      card={card}
                      onOpen={() => {
                        setOpenCardId(card.id);
                        setOpenCardBoardId(card.boardId);
                      }}
                      actions={
                        canEdit ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onMoveToBacklog(card.id)}
                          >
                            <Undo2 aria-hidden="true" />
                            {t("moveToBacklog")}
                          </Button>
                        ) : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {openCardId && openCardBoardId ? (
        <CardDetailDialog
          cardId={openCardId}
          boardId={openCardBoardId}
          canEdit={canEdit}
          members={members}
          open
          onOpenChange={(next) => {
            if (!next) {
              setOpenCardId(null);
              setOpenCardBoardId(null);
            }
          }}
        />
      ) : null}
    </div>
  );
}

export { SprintBoard };
