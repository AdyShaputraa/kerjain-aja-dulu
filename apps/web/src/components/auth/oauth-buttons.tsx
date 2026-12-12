"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { oauthUrl } from "@/lib/auth/session";

function OAuthButtons() {
  const t = useTranslations("Auth.login");

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("or")}
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" asChild>
          <a href={oauthUrl("google")}>{t("google")}</a>
        </Button>
        <Button variant="outline" asChild>
          <a href={oauthUrl("github")}>{t("github")}</a>
        </Button>
      </div>
    </div>
  );
}

export { OAuthButtons };
