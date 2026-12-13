"use client";

import { CalendarRange, Pencil, Play, Square, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { WorkspaceSprint } from "@/lib/api/workspace";

const STATUS_STYLES: Record<WorkspaceSprint["status"], string> = {
  planned: "border-border bg-muted text-muted-foreground",
  active: "border-primary/40 bg-primary/10 text-primary",
  completed: "border-success/40 bg-success/10 text-success",
};

interface SprintHeaderProps {
  sprint: WorkspaceSprint;
  canEdit: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onStart?: () => void;
  onComplete?: () => void;
}

function SprintHeader({
  sprint,
  canEdit,
  onEdit,
  onDelete,
  onStart,
  onComplete,
}: SprintHeaderProps) {
  const t = useTranslations("Sprints");
  const format = useFormatter();
  const dates =
    sprint.startDate || sprint.endDate
      ? [
          sprint.startDate
            ? format.dateTime(new Date(sprint.startDate), {
                dateStyle: "medium",
                timeZone: "UTC",
              })
            : "…",
          sprint.endDate
            ? format.dateTime(new Date(sprint.endDate), {
                dateStyle: "medium",
                timeZone: "UTC",
              })
            : "…",
        ].join(" – ")
      : t("noDates");

  return (
    <header className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold",
                STATUS_STYLES[sprint.status],
              )}
            >
              {t(`status.${sprint.status}`)}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("cardCount", { count: sprint.cardCount })}
            </span>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">{sprint.name}</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {sprint.goal ?? t("noGoal")}
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarRange className="size-3.5" aria-hidden="true" />
            {dates}
          </p>
        </div>

        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            {onEdit ? (
              <Button type="button" variant="outline" size="sm" onClick={onEdit}>
                <Pencil aria-hidden="true" />
                {t("editSprint")}
              </Button>
            ) : null}
            {sprint.status === "planned" && onStart ? (
              <Button type="button" size="sm" onClick={onStart}>
                <Play aria-hidden="true" />
                {t("startSprint")}
              </Button>
            ) : null}
            {sprint.status === "active" && onComplete ? (
              <Button type="button" size="sm" onClick={onComplete}>
                <Square aria-hidden="true" />
                {t("completeSprint")}
              </Button>
            ) : null}
            {sprint.status === "planned" && onDelete ? (
              <Button type="button" variant="outline" size="sm" onClick={onDelete}>
                <Trash2 aria-hidden="true" />
                {t("deleteSprint")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export { SprintHeader };
