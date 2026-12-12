"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import type { RealtimeConnectionState } from "@/lib/realtime/realtime";

interface RealtimeStatusBannerProps {
  state: RealtimeConnectionState;
  onRetry: () => void;
}

function RealtimeStatusBanner({ state, onRetry }: RealtimeStatusBannerProps) {
  const t = useTranslations("Realtime");

  if (state === "connected") {
    return null;
  }

  const message =
    state === "polling"
      ? t("polling")
      : state === "reconnecting"
        ? t("reconnecting")
        : t("connecting");

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm"
    >
      <p className="flex items-center gap-2">
        <WifiOff className="size-4 text-warning" aria-hidden="true" />
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw aria-hidden="true" />
        {t("retry")}
      </Button>
    </div>
  );
}

export { RealtimeStatusBanner };
