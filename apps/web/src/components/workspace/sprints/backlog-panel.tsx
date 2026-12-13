"use client";

import { ArrowDown, ArrowUp, Inbox, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { moveBounds } from "@/lib/board/board-state";

import { CardRow } from "./card-row";

import type { BacklogCard, WorkspaceSprint } from "@/lib/api/workspace";

interface BacklogPanelProps {
  cards: BacklogCard[];
  sprints: WorkspaceSprint[];
  canEdit: boolean;
  pendingCardId?: string | null;
  onAssign(cardId: string, sprintId: string): void;
  onReorder(cardId: string, index: number): void;
}

function BacklogPanel({
  cards,
  sprints,
  canEdit,
  pendingCardId,
  onAssign,
  onReorder,
}: BacklogPanelProps) {
  const t = useTranslations("Sprints");
  const defaultSprintId =
    sprints.find((sprint) => sprint.status === "active")?.id ?? sprints[0]?.id ?? "";
  const [selection, setSelection] = useState<Record<string, string>>({});

  if (cards.length === 0) {
    return (
      <section aria-labelledby="backlog-heading" className="space-y-3">
        <div>
          <h2 id="backlog-heading" className="text-lg font-semibold tracking-tight">
            {t("backlogHeading")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("backlogDescription")}</p>
        </div>
        <EmptyState
          icon={Inbox}
          title={t("backlogEmptyTitle")}
          description={t("backlogEmptyDescription")}
        />
      </section>
    );
  }

  return (
    <section aria-labelledby="backlog-heading" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="backlog-heading" className="text-lg font-semibold tracking-tight">
            {t("backlogHeading")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("backlogDescription")}</p>
        </div>
        <p className="text-sm text-muted-foreground">
          {t("backlogCardCount", { count: cards.length })}
        </p>
      </div>

      <ul className="space-y-2">
        {cards.map((card, index) => {
          const selected = selection[card.id] ?? defaultSprintId;
          const pending = pendingCardId === card.id;

          return (
            <CardRow
              key={card.id}
              card={card}
              meta={`${card.boardName} · ${card.listName}`}
              actions={
                canEdit ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("moveUp", { title: card.title })}
                      disabled={index === 0 || pending}
                      onClick={() => onReorder(card.id, index - 1)}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("moveDown", { title: card.title })}
                      disabled={index === cards.length - 1 || pending}
                      onClick={() => onReorder(card.id, index + 1)}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>

                    {sprints.length > 0 ? (
                      <>
                        <label className="sr-only" htmlFor={`backlog-sprint-${card.id}`}>
                          {t("targetSprintLabel", { title: card.title })}
                        </label>
                        <select
                          id={`backlog-sprint-${card.id}`}
                          value={selected}
                          disabled={pending}
                          onChange={(event) =>
                            setSelection((current) => ({
                              ...current,
                              [card.id]: event.target.value,
                            }))
                          }
                          className="h-9 max-w-44 rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {sprints.map((sprint) => (
                            <option key={sprint.id} value={sprint.id}>
                              {sprint.name}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending || selected.length === 0}
                          onClick={() => onAssign(card.id, selected)}
                        >
                          <Send aria-hidden="true" />
                          {pending ? t("moving") : t("moveToSprint")}
                        </Button>
                      </>
                    ) : null}
                  </>
                ) : undefined
              }
            />
          );
        })}
      </ul>
    </section>
  );
}

export { BacklogPanel };

export function moveForBacklog(cards: BacklogCard[], cardId: string, index: number) {
  return moveBounds(
    cards.filter((card) => card.id !== cardId),
    index,
  );
}
