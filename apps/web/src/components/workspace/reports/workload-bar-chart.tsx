"use client";

import { useTranslations } from "next-intl";

import type { ReportWorkload } from "@/lib/api/reports";

function WorkloadBarChart({ workload }: { workload: ReportWorkload }) {
  const t = useTranslations("Reports");
  const max = Math.max(1, ...workload.members.map((member) => member.assigned));

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <header className="space-y-1">
        <h2 className="font-semibold">{t("workload.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("workload.description")}</p>
      </header>

      {workload.members.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("workload.empty")}</p>
      ) : (
        <>
          <ul className="space-y-3" aria-label={t("workload.title")}>
            {workload.members.map((member) => (
              <li key={member.userId} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{member.name ?? member.email}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {t("workload.assigned", {
                      assigned: member.assigned,
                      completed: member.completed,
                      overdue: member.overdue,
                    })}
                  </span>
                </div>
                <div
                  role="img"
                  aria-label={t("workload.barLabel", {
                    name: member.name ?? member.email,
                    assigned: member.assigned,
                  })}
                  className="h-2.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.max(4, (member.assigned / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <table className="sr-only">
            <caption>{t("workload.tableCaption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("workload.member")}</th>
                <th scope="col">{t("workload.assignedHeader")}</th>
                <th scope="col">{t("workload.completedHeader")}</th>
                <th scope="col">{t("workload.overdueHeader")}</th>
              </tr>
            </thead>
            <tbody>
              {workload.members.map((member) => (
                <tr key={member.userId}>
                  <th scope="row">{member.name ?? member.email}</th>
                  <td>{member.assigned}</td>
                  <td>{member.completed}</td>
                  <td>{member.overdue}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {workload.unassigned > 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("workload.unassigned", { count: workload.unassigned })}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

export { WorkloadBarChart };
