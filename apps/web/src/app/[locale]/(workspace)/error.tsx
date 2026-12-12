"use client";

import * as Sentry from "@sentry/nextjs";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { ErrorState } from "@/components/states";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("ErrorPage");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    Sentry.captureException(error);
    headingRef.current?.focus();
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl py-10">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only outline-none">
        {t("title")}
      </h1>
      <ErrorState
        title={t("title")}
        description={t("description")}
        retryLabel={t("retry")}
        onRetry={reset}
      />
    </div>
  );
}
