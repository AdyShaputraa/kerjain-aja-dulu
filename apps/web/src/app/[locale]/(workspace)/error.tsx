"use client";

import * as Sentry from "@sentry/nextjs";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { ErrorState } from "@/components/states";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("ErrorPage");

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl py-10">
      <ErrorState
        title={t("title")}
        description={t("description")}
        retryLabel={t("retry")}
        onRetry={reset}
      />
    </div>
  );
}
