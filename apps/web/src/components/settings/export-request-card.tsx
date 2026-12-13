"use client";

import { Download, FileClock } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { usePrivacyExports } from "@/lib/privacy/use-privacy";

import type { DataExportStatus } from "@/lib/api/privacy";

const STATUS_TONE: Record<DataExportStatus, string> = {
  queued: "bg-muted text-muted-foreground",
  processing: "bg-warning/10 text-warning",
  ready: "bg-success/10 text-success",
  failed: "bg-danger/10 text-danger",
};

function ExportRequestCard() {
  const t = useTranslations("Privacy");
  const format = useFormatter();
  const exports = usePrivacyExports();
  const active = exports.exports.some(
    (entry) => entry.status === "queued" || entry.status === "processing",
  );

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-semibold">{t("export.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("export.description")}</p>
        </div>
        <Button
          type="button"
          onClick={() => exports.request.mutate()}
          disabled={active || exports.request.isPending}
        >
          <FileClock aria-hidden="true" />
          {exports.request.isPending ? t("export.requesting") : t("export.request")}
        </Button>
      </header>

      {exports.isLoading ? <LoadingState label={t("export.loading")} rows={2} /> : null}
      {!exports.isLoading && exports.isError ? (
        <ErrorState
          title={t("export.errorTitle")}
          description={t("export.errorDescription")}
          retryLabel={t("retry")}
          onRetry={() => void exports.refetch()}
        />
      ) : null}
      {!exports.isLoading && !exports.isError && exports.exports.length === 0 ? (
        <EmptyState title={t("export.emptyTitle")} description={t("export.emptyDescription")} />
      ) : null}

      {exports.exports.length > 0 ? (
        <ul className="space-y-2">
          {exports.exports.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  {t("export.created", {
                    date: format.dateTime(new Date(entry.createdAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {entry.status === "ready" && entry.expiresAt
                    ? t("export.expires", {
                        date: format.dateTime(new Date(entry.expiresAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                      })
                    : (entry.error ?? t(`export.status.${entry.status}`))}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[entry.status]}`}
                >
                  {t(`export.status.${entry.status}`)}
                </span>
                {entry.status === "ready" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={exports.download.isPending}
                    onClick={() => exports.download.mutate(entry.id)}
                  >
                    <Download aria-hidden="true" />
                    {t("export.download")}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export { ExportRequestCard };
