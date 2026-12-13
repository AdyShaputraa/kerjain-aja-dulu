"use client";

import { useTranslations } from "next-intl";

import type { ReportSummary } from "@/lib/api/reports";

function MetricsTable({ summary }: { summary: ReportSummary }) {
  const t = useTranslations("Reports");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <h2 className="border-b border-border px-4 py-3 font-semibold">{t("metrics.byList")}</h2>
        {summary.byList.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{t("metrics.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th scope="col" className="px-4 py-2 font-medium">
                    {t("metrics.list")}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    {t("metrics.cards")}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    {t("metrics.completed")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.byList.map((row) => (
                  <tr key={row.listId} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="px-4 py-2 text-left font-normal">
                      {row.name}
                    </th>
                    <td className="px-4 py-2 text-right tabular-nums">{row.count}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.completed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <h2 className="border-b border-border px-4 py-3 font-semibold">
          {t("metrics.byAssignee")}
        </h2>
        {summary.byAssignee.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{t("metrics.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th scope="col" className="px-4 py-2 font-medium">
                    {t("metrics.member")}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    {t("metrics.cards")}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    {t("metrics.completed")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summary.byAssignee.map((row) => (
                  <tr key={row.userId} className="border-b border-border/60 last:border-0">
                    <th scope="row" className="px-4 py-2 text-left font-normal">
                      {row.name ?? row.email}
                    </th>
                    <td className="px-4 py-2 text-right tabular-nums">{row.count}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{row.completed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export { MetricsTable };
