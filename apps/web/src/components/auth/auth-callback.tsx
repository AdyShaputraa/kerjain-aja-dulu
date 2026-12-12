"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { refreshSession } from "@/lib/auth/session";

function AuthCallback() {
  const t = useTranslations("Auth.callback");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }

    started.current = true;

    refreshSession().then((refreshed) => {
      if (refreshed) {
        router.replace("/dashboard");
      } else {
        setFailed(true);
      }
    });
  }, [router]);

  return (
    <section className="rounded-lg border border-border bg-card p-6 text-center shadow-soft">
      <h1 className="text-2xl font-semibold tracking-tight">
        {failed ? t("errorTitle") : t("title")}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {failed ? t("errorDescription") : t("description")}
      </p>

      <div className="mt-5">
        {failed ? (
          <Button asChild className="w-full">
            <Link href="/login">{t("login")}</Link>
          </Button>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 text-sm"
          >
            <span className="size-4 animate-spin rounded-full border-2 border-muted border-t-primary" />
            {t("description")}
          </div>
        )}
      </div>
    </section>
  );
}

export { AuthCallback };
