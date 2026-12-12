"use client";

import { CalendarDays, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { APP_TIME_ZONE } from "@/i18n/routing";
import { cn } from "@/lib/utils";

interface DueDatePickerProps {
  dueDate: string | null;
  readOnly: boolean;
  pending: boolean;
  onChange(dueDate: string | null): void;
}

export type DueDateStatus = "overdue" | "soon" | "normal" | null;

export function dueDateStatus(dueDate: string | null, now = Date.now()): DueDateStatus {
  if (!dueDate) {
    return null;
  }

  const date = new Date(dueDate);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  if (date.getTime() < now) {
    return "overdue";
  }

  return date.getTime() - now < 48 * 60 * 60 * 1000 ? "soon" : "normal";
}

export function dateInputValue(dueDate: string | null): string {
  if (!dueDate) {
    return "";
  }

  const date = new Date(dueDate);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function endOfDayIso(value: string): string | null {
  if (value.length === 0) {
    return null;
  }

  const date = new Date(`${value}T23:59:59.999+07:00`);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function DueDatePicker({ dueDate, readOnly, pending, onChange }: DueDatePickerProps) {
  const t = useTranslations("CardDetail");
  const format = useFormatter();
  const date = dueDate ? new Date(dueDate) : null;
  const valid = date !== null && !Number.isNaN(date.getTime());
  const status = dueDateStatus(dueDate);
  const statusLabel =
    status === "overdue" ? t("dueOverdue") : status === "soon" ? t("dueSoon") : t("dueNormal");
  const statusClass =
    status === "overdue"
      ? "bg-danger/10 text-danger"
      : status === "soon"
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "bg-muted text-muted-foreground";

  if (readOnly) {
    if (!valid || date === null) {
      return <p className="text-sm text-muted-foreground">{t("dueDateNone")}</p>;
    }

    return (
      <p className="inline-flex items-center gap-1.5 text-sm">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
        <span>{format.dateTime(date, { day: "numeric", month: "short", year: "numeric" })}</span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", statusClass)}>
          {statusLabel}
        </span>
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {valid && date !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm">
            <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
            {format.dateTime(date, { day: "numeric", month: "short", year: "numeric" })}
          </span>
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", statusClass)}>
            {statusLabel}
          </span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("dueDateNone")}</p>
      )}

      <div className="flex items-center gap-2">
        <label htmlFor="card-due-date" className="sr-only">
          {t("dueDateLabel")}
        </label>
        <input
          id="card-due-date"
          type="date"
          value={dateInputValue(dueDate)}
          disabled={pending}
          onChange={(event) => onChange(endOfDayIso(event.target.value))}
          className="h-8 flex-1 rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
        />
        {dueDate ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={pending}
            aria-label={t("clearDueDate")}
            className="rounded-md p-1.5 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {pending ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t("dueDateSaving")}
        </p>
      ) : null}
    </div>
  );
}
