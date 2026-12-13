"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRetention } from "@/lib/privacy/use-privacy";

function RetentionInfo({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations("Privacy");
  const retention = useRetention(canEdit);
  const [activityDays, setActivityDays] = useState(365);
  const [notificationDays, setNotificationDays] = useState(180);
  const [exportHours, setExportHours] = useState(24);

  useEffect(() => {
    if (!retention.retention) {
      return;
    }

    setActivityDays(retention.retention.activityDays);
    setNotificationDays(retention.retention.notificationDays);
    setExportHours(retention.retention.exportHours);
  }, [retention.retention]);

  if (!canEdit) {
    return (
      <section className="space-y-2 rounded-lg border border-border bg-card p-4">
        <h2 className="font-semibold">{t("retention.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("retention.memberDescription")}</p>
      </section>
    );
  }

  if (retention.isLoading) {
    return <LoadingState label={t("retention.loading")} rows={3} />;
  }

  if (retention.isError) {
    return (
      <ErrorState
        title={t("retention.errorTitle")}
        description={t("retention.errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void retention.refetch()}
      />
    );
  }

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <header className="space-y-1">
        <h2 className="font-semibold">{t("retention.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("retention.description")}</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label htmlFor="retention-activity" className="text-sm font-medium">
            {t("retention.activityDays")}
          </label>
          <Input
            id="retention-activity"
            type="number"
            min={7}
            max={3650}
            value={activityDays}
            onChange={(event) => setActivityDays(Number(event.target.value))}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="retention-notification" className="text-sm font-medium">
            {t("retention.notificationDays")}
          </label>
          <Input
            id="retention-notification"
            type="number"
            min={7}
            max={3650}
            value={notificationDays}
            onChange={(event) => setNotificationDays(Number(event.target.value))}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="retention-export" className="text-sm font-medium">
            {t("retention.exportHours")}
          </label>
          <Input
            id="retention-export"
            type="number"
            min={1}
            max={720}
            value={exportHours}
            onChange={(event) => setExportHours(Number(event.target.value))}
          />
        </div>
      </div>
      <Button
        type="button"
        disabled={retention.update.isPending}
        onClick={() => retention.update.mutate({ activityDays, notificationDays, exportHours })}
      >
        {retention.update.isPending ? t("saving") : t("retention.save")}
      </Button>
    </section>
  );
}

export { RetentionInfo };
