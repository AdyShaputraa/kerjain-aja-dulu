"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAutomationRuns } from "@/lib/automation/use-automation";

import type { AutomationRule } from "@/lib/api/automation";

function RunLogDialog({
  rule,
  open,
  onOpenChange,
}: {
  rule: AutomationRule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("Automation");
  const format = useFormatter();
  const [status, setStatus] = useState<"success" | "failed" | "">("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const runs = useAutomationRuns(rule?.id ?? null, status || undefined, cursor);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("runLogTitle", { name: rule?.name ?? "" })}</DialogTitle>
          <DialogDescription>{t("runLogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <label htmlFor="run-status" className="text-sm font-medium">
            {t("runStatus")}
          </label>
          <select
            id="run-status"
            value={status}
            onChange={(event) => {
              setCursor(undefined);
              setStatus(event.target.value as "success" | "failed" | "");
            }}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="">{t("status.all")}</option>
            <option value="success">{t("status.success")}</option>
            <option value="failed">{t("status.failed")}</option>
          </select>
        </div>

        {runs.isLoading ? <LoadingState label={t("runLoading")} rows={4} /> : null}
        {!runs.isLoading && runs.isError ? (
          <ErrorState
            title={t("runErrorTitle")}
            description={t("runErrorDescription")}
            retryLabel={t("retry")}
            onRetry={() => void runs.refetch()}
          />
        ) : null}
        {!runs.isLoading && !runs.isError && runs.runs.length === 0 ? (
          <EmptyState title={t("runEmptyTitle")} description={t("runEmptyDescription")} />
        ) : null}
        {runs.runs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t("runTable.status")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t("runTable.card")}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t("runTable.finished")}
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    {t("runTable.detail")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {runs.runs.map((run) => (
                  <tr key={run.id} className="border-b border-border/60 last:border-0 align-top">
                    <td className="py-2 pr-3">
                      <span className={run.status === "success" ? "text-success" : "text-danger"}>
                        {t(`status.${run.status}`)}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{run.cardId ?? "—"}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {format.dateTime(new Date(run.finishedAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="py-2">
                      {run.error ??
                        run.actionsResult
                          .map((result) => `${result.type}: ${result.status}`)
                          .join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {runs.nextCursor ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCursor(runs.nextCursor ?? undefined)}
          >
            {t("loadMore")}
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export { RunLogDialog };
