"use client";

import { ScrollText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useTeamData } from "@/lib/team/use-team";
import { useAuditLogs } from "@/lib/audit/use-audit";

import { AuditDetailDrawer } from "./audit-detail-drawer";
import { AuditFilters, type AuditFiltersValue } from "./audit-filters";
import { AuditLogTable } from "./audit-log-table";

import type { AuditLog } from "@/lib/api/audit";

const EMPTY_FILTERS: AuditFiltersValue = { actor: "", action: "", from: "", to: "" };

function AuditLogView() {
  const t = useTranslations("Audit");
  const team = useTeamData();
  const [filters, setFilters] = useState<AuditFiltersValue>(EMPTY_FILTERS);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const query = useAuditLogs({
    ...(filters.actor ? { actor: filters.actor } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to } : {}),
    ...(cursor ? { cursor } : {}),
    limit: 25,
  });
  const isAdmin = query.membership?.role === "owner" || query.membership?.role === "admin";

  useEffect(() => {
    setLogs((current) => {
      if (!cursor) {
        return query.logs;
      }

      const merged = new Map(current.map((log) => [log.id, log]));

      for (const log of query.logs) {
        merged.set(log.id, log);
      }

      return [...merged.values()];
    });
  }, [query.logs, cursor]);

  function changeFilters(value: AuditFiltersValue): void {
    setFilters(value);
    setCursor(undefined);
    setLogs([]);
  }

  if (query.isLoading) {
    return <LoadingState label={t("loading")} rows={6} />;
  }

  if (!isAdmin) {
    return <EmptyState title={t("forbiddenTitle")} description={t("forbiddenDescription")} />;
  }

  if (query.isError) {
    return (
      <ErrorState
        title={t("errorTitle")}
        description={t("errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
      </header>

      <AuditFilters value={filters} members={team.data?.members ?? []} onChange={changeFilters} />

      {logs.length === 0 ? (
        <EmptyState icon={ScrollText} title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <>
          <AuditLogTable
            logs={logs}
            onSelect={(log) => {
              setSelected(log);
              setDetailOpen(true);
            }}
          />
          {query.nextCursor ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setCursor(query.nextCursor ?? undefined)}
            >
              {t("loadMore")}
            </Button>
          ) : null}
        </>
      )}

      <AuditDetailDrawer log={selected} open={detailOpen} onOpenChange={setDetailOpen} />
    </div>
  );
}

export { AuditLogView };
