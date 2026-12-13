"use client";

import { useTranslations } from "next-intl";

import type { ReportSummary } from "@/lib/api/reports";

const CARDS = [
  { key: "cards", tone: "bg-primary/10 text-primary" },
  { key: "completed", tone: "bg-success/10 text-success" },
  { key: "overdue", tone: "bg-danger/10 text-danger" },
  { key: "unassigned", tone: "bg-warning/10 text-warning" },
] as const;

function ReportSummaryCards({ summary }: { summary: ReportSummary }) {
  const t = useTranslations("Reports");

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {CARDS.map((card) => (
        <div key={card.key} className="rounded-lg border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">{t(`summary.${card.key}`)}</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{summary.totals[card.key]}</p>
          <span
            aria-hidden="true"
            className={`mt-3 block h-1 rounded-full ${card.tone.split(" ")[0] ?? ""}`}
          />
        </div>
      ))}
    </div>
  );
}

export { ReportSummaryCards };
