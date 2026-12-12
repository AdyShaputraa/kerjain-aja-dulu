"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useUserProfile, useUserSettingsMutations } from "@/lib/settings/use-settings";

const TIMEZONES = [
  "UTC",
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
];

function initials(name: string | null, email: string): string {
  const source = name?.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);

  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

function ProfileSettings() {
  const t = useTranslations("Settings");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { profile, isLoading, isError, refetch } = useUserProfile();
  const mutations = useUserSettingsMutations();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [nextLocale, setNextLocale] = useState<"id" | "en">(locale === "en" ? "en" : "id");
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!profile) {
      return;
    }

    setName(profile.name ?? "");
    setTimezone(profile.timezone);
    setNextLocale(profile.locale);
  }, [profile]);

  if (isLoading) {
    return <LoadingState label={t("profile.loading")} rows={5} />;
  }

  if (isError) {
    return (
      <ErrorState
        title={t("profile.errorTitle")}
        description={t("profile.errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!profile) {
    return (
      <EmptyState
        title={t("profile.emptyTitle")}
        description={t("profile.emptyDescription")}
        action={<Button onClick={() => void refetch()}>{t("retry")}</Button>}
      />
    );
  }

  const timezones = TIMEZONES.includes(profile.timezone)
    ? TIMEZONES
    : [profile.timezone, ...TIMEZONES];
  const dirty =
    name.trim() !== (profile.name ?? "") ||
    timezone !== profile.timezone ||
    nextLocale !== profile.locale;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    if (name.trim().length > 120) {
      setFormError(t("profile.nameTooLong"));
      return;
    }

    try {
      await mutations.updateProfile.mutateAsync({
        name: name.trim().length > 0 ? name.trim() : null,
        timezone,
        locale: nextLocale,
      });
      setStatus(t("profile.saved"));
      toast.success(t("profile.saved"));

      if (nextLocale !== locale) {
        router.replace(pathname, { locale: nextLocale });
      }
    } catch (cause) {
      setFormError(cause instanceof Error && cause.message ? cause.message : t("errors.generic"));
    }
  }

  return (
    <form className="max-w-2xl space-y-6" onSubmit={(event) => void handleSubmit(event)}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-14 place-items-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
        >
          {initials(profile.name, profile.email)}
        </span>
        <div>
          <h2 className="text-lg font-semibold">{t("profile.heading")}</h2>
          <p className="text-sm text-muted-foreground">{t("profile.description")}</p>
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="profile-email" className="text-sm font-medium">
          {t("profile.email")}
        </label>
        <Input id="profile-email" value={profile.email} readOnly disabled />
        <p className="text-xs text-muted-foreground">{t("profile.emailHint")}</p>
      </div>

      <div className="space-y-2">
        <label htmlFor="profile-name" className="text-sm font-medium">
          {t("profile.name")}
        </label>
        <Input
          id="profile-name"
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          disabled={mutations.updateProfile.isPending}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="profile-locale" className="text-sm font-medium">
            {t("profile.locale")}
          </label>
          <select
            id="profile-locale"
            value={nextLocale}
            onChange={(event) => setNextLocale(event.target.value as "id" | "en")}
            className="h-11 w-full rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <option value="id">{t("locales.id")}</option>
            <option value="en">{t("locales.en")}</option>
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="profile-timezone" className="text-sm font-medium">
            {t("profile.timezone")}
          </label>
          <select
            id="profile-timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            className="h-11 w-full rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            {timezones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </div>
      </div>

      {formError ? (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <p role="status" aria-live="polite" className="text-sm text-success">
        {status}
      </p>

      <Button type="submit" disabled={!dirty || mutations.updateProfile.isPending}>
        {mutations.updateProfile.isPending ? t("saving") : t("save")}
      </Button>
    </form>
  );
}

export { ProfileSettings };
