"use client";

import { CalendarDays, CircleCheck, CircleDashed } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { CardTypeBadge } from "@/components/workspace/cards/card-type-badge";
import { cn } from "@/lib/utils";

import type { WorkspaceCard } from "@/lib/api/workspace";

interface CardRowProps {
  card: WorkspaceCard;
  meta?: string;
  actions?: ReactNode;
  onOpen?: () => void;
}

function CardRow({ card, meta, actions, onOpen }: CardRowProps) {
  const t = useTranslations("Sprints");
  const format = useFormatter();
  const completed = card.completedAt !== null && card.completedAt !== undefined;
  const dueDate = card.dueDate ? new Date(card.dueDate) : null;
  const overdue = dueDate !== null && !completed && dueDate.getTime() < Date.now();

  return (
    <li className="flex flex-col gap-2 rounded-md border border-border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CardTypeBadge type={card.type} />
          {onOpen ? (
            <button
              type="button"
              className="min-w-0 rounded text-left text-sm font-medium break-words outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              onClick={onOpen}
            >
              {card.title}
            </button>
          ) : (
            <p className="min-w-0 text-sm font-medium break-words">{card.title}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {meta ? <span>{meta}</span> : null}
          {dueDate ? (
            <span
              className={cn("inline-flex items-center gap-1", overdue && "font-medium text-danger")}
            >
              <CalendarDays className="size-3.5" aria-hidden="true" />
              <span className="sr-only">{overdue ? t("overdue") : t("dueDate")}: </span>
              {format.dateTime(dueDate, { day: "numeric", month: "short" })}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            {completed ? (
              <CircleCheck className="size-3.5 text-success" aria-hidden="true" />
            ) : (
              <CircleDashed className="size-3.5" aria-hidden="true" />
            )}
            {completed ? t("cardStatusDone") : t("cardStatusOpen")}
          </span>
        </div>
      </div>

      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-1">{actions}</div> : null}
    </li>
  );
}

export { CardRow };
