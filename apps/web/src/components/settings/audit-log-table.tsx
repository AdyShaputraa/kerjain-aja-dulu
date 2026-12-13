"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { AuditLog } from "@/lib/api/audit";

function AuditLogTable({
  logs,
  onSelect,
}: {
  logs: AuditLog[];
  onSelect: (log: AuditLog) => void;
}) {
  const t = useTranslations("Audit");
  const format = useFormatter();

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th scope="col" className="px-4 py-3 font-medium">
              {t("table.time")}
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              {t("table.actor")}
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              {t("table.action")}
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              {t("table.entity")}
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              {t("table.detail")}
            </th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr key={log.id} className="border-b border-border/60 last:border-0">
              <td className="px-4 py-3 whitespace-nowrap">
                {format.dateTime(new Date(log.createdAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </td>
              <td className="px-4 py-3">{log.actorName ?? t("table.systemActor")}</td>
              <td className="px-4 py-3 font-mono text-xs">{log.action}</td>
              <td className="px-4 py-3">
                <span className="text-muted-foreground">{log.entityType}</span>
                {log.entityId ? (
                  <span className="ml-1 font-mono text-xs">{log.entityId.slice(0, 8)}…</span>
                ) : null}
              </td>
              <td className="px-4 py-3 text-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onSelect(log)}
                  aria-label={t("table.openDetail", { action: log.action })}
                >
                  {t("table.view")}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export { AuditLogTable };
