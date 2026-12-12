"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useUserProfile, useUserSettingsMutations } from "@/lib/settings/use-settings";

import type { ThemePreference, UserLocale } from "@/lib/api/users";

function PreferenceSettings() {
  const t = useTranslations("Settings");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme } = useTheme();
  const { profile, isLoading, isError, refetch } = useUserProfile();
  const mutations = useUserSettingsMutations();
  const [theme, setSelectedTheme] = useState<ThemePreference>("system");
  const [nextLocale, setNextLocale] = useState<UserLocale>(locale === "en" ? "en" : "id");
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!profile) {
      return;
    }

    setSelectedTheme(profile.preferences.theme);
    setNextLocale(profile.preferences.locale);
    setTheme(profile.preferences.theme);
  }, [profile, setTheme]);

  if (isLoading) {
    return <LoadingState label={t("preferences.loading")} rows={4} />;
  }

  if (isError) {
    return (
      <ErrorState
        title={t("preferences.errorTitle")}
        description={t("preferences.errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!profile) {
    return (
      <EmptyState
        title={t("preferences.emptyTitle")}
        description={t("preferences.emptyDescription")}
        action={<Button onClick={() => void refetch()}>{t("retry")}</Button>}
      />
    );
  }

  const dirty = theme !== profile.preferences.theme || nextLocale !== profile.preferences.locale;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    try {
      await mutations.updatePreferences.mutateAsync({ theme, locale: nextLocale });
      setTheme(theme);
      setStatus(t("preferences.saved"));
      toast.success(t("preferences.saved"));

      if (nextLocale !== locale) {
        router.replace(pathname, { locale: nextLocale });
      }
    } catch (cause) {
      setFormError(cause instanceof Error && cause.message ? cause.message : t("errors.generic"));
    }
  }

  return (
    <form className="max-w-2xl space-y-6" onSubmit={(event) => void handleSubmit(event)}>
      <div>
        <h2 className="text-lg font-semibold">{t("preferences.heading")}</h2>
        <p className="text-sm text-muted-foreground">{t("preferences.description")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="preference-theme" className="text-sm font-medium">
            {t("preferences.theme")}
          </label>
          <select
            id="preference-theme"
            value={theme}
            onChange={(event) => setSelectedTheme(event.target.value as ThemePreference)}
            className="h-11 w-full rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <option value="system">{t("themes.system")}</option>
            <option value="light">{t("themes.light")}</option>
            <option value="dark">{t("themes.dark")}</option>
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="preference-locale" className="text-sm font-medium">
            {t("preferences.locale")}
          </label>
          <select
            id="preference-locale"
            value={nextLocale}
            onChange={(event) => setNextLocale(event.target.value as UserLocale)}
            className="h-11 w-full rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <option value="id">{t("locales.id")}</option>
            <option value="en">{t("locales.en")}</option>
          </select>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <p className="text-sm font-medium">{t("preferences.notificationsHeading")}</p>
        <p className="mb-3 text-sm text-muted-foreground">
          {t("preferences.notificationsDescription")}
        </p>
        <Button asChild variant="outline">
          <Link href="/settings/notifications">{t("preferences.openNotifications")}</Link>
        </Button>
      </div>

      {formError ? (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className="text-sm text-success">
        {status}
      </p>

      <Button type="submit" disabled={!dirty || mutations.updatePreferences.isPending}>
        {mutations.updatePreferences.isPending ? t("saving") : t("save")}
      </Button>
    </form>
  );
}

export { PreferenceSettings };
