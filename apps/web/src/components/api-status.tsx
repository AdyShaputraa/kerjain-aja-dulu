"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleCheck, RotateCcw, ServerCrash } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { fetchPing, pingQueryKey } from "@/lib/api/ping";

function ApiStatus() {
  const t = useTranslations("ApiStatus");
  const format = useFormatter();
  const query = useQuery({
    queryKey: pingQueryKey,
    queryFn: ({ signal }) => fetchPing(signal),
    refetchOnWindowFocus: false,
  });

  if (query.isPending) {
    return (
      <section
        aria-label={t("label")}
        aria-busy="true"
        className="rounded-lg border border-border bg-card p-4 shadow-soft"
      >
        <div role="status" aria-live="polite" className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-44" />
          </div>
          <span className="sr-only">{t("loading")}</span>
        </div>
      </section>
    );
  }

  if (query.isError || query.isRefetchError) {
    const apiError = query.error instanceof ApiError ? query.error : null;
    const description =
      apiError && apiError.status > 0
        ? t("errorStatus", { status: apiError.status })
        : t("errorDescription");

    return (
      <section
        aria-label={t("label")}
        className="rounded-lg border border-danger/30 bg-danger/5 p-4"
      >
        <div role="alert" className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-danger/10 text-danger">
            <ServerCrash className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-sm font-semibold">{t("errorTitle")}</p>
            <p className="text-sm text-muted-foreground">{description}</p>
            {apiError?.requestId ? (
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {t("requestId", { requestId: apiError.requestId })}
              </p>
            ) : null}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RotateCcw aria-hidden="true" />
            {query.isFetching ? t("retrying") : t("retry")}
          </Button>
        </div>
      </section>
    );
  }

  const checkedAt = format.dateTime(new Date(query.data.timestamp), {
    timeStyle: "medium",
  });

  return (
    <section
      aria-label={t("label")}
      className="rounded-lg border border-border bg-card p-4 shadow-soft"
    >
      <div className="flex items-center gap-3" aria-live="polite">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success/10 text-success">
          <CircleCheck className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("connected")}</p>
          <p className="text-xs text-muted-foreground">{t("checkedAt", { time: checkedAt })}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label={t("refresh")}
          title={t("refresh")}
        >
          <RotateCcw className={query.isFetching ? "animate-spin" : undefined} aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}

export { ApiStatus };
