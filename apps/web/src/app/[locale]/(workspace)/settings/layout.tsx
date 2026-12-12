import { getTranslations } from "next-intl/server";

import { SettingsTabs } from "@/components/settings/settings-tabs";

import type { ReactNode } from "react";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("Settings");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header className="space-y-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
      </header>
      <SettingsTabs />
      <div>{children}</div>
    </div>
  );
}
