"use client";

import { useTranslations } from "next-intl";

import type { Throughput } from "@/lib/api/reports";

function ThroughputBarChart({ throughput }: { throughput: Throughput }) {
  const t = useTranslations("Reports");
  const max = Math.max(1, ...throughput.sprints.map((sprint) => sprint.completedCards));

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <header className="space-y-1">
        <h2 className="font-semibold">{t("throughput.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("throughput.description")}</p>
      </header>

      {throughput.sprints.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("throughput.empty")}</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={t("throughput.chartLabel", { count: throughput.sprints.length })}
            className="flex h-40 items-end gap-2 overflow-x-auto"
          >
            {throughput.sprints.map((sprint) => (
              <div
                key={sprint.sprintId}
                className="flex min-w-14 flex-1 flex-col items-center gap-1"
              >
                <span className="text-xs font-medium tabular-nums">{sprint.completedCards}</span>
                <div
                  className="w-full rounded-t-md bg-primary"
                  style={{
                    height: `${Math.max(6, (sprint.completedCards / max) * 100)}%`,
                  }}
                />
                <span className="max-w-20 truncate text-[10px] text-muted-foreground">
                  {sprint.name}
                </span>
              </div>
            ))}
          </div>
          <table className="sr-only">
            <caption>{t("throughput.tableCaption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("throughput.sprint")}</th>
                <th scope="col">{t("throughput.completedHeader")}</th>
                <th scope="col">{t("throughput.totalHeader")}</th>
              </tr>
            </thead>
            <tbody>
              {throughput.sprints.map((sprint) => (
                <tr key={sprint.sprintId}>
                  <th scope="row">{sprint.name}</th>
                  <td>{sprint.completedCards}</td>
                  <td>{sprint.totalCards}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

export { ThroughputBarChart };
