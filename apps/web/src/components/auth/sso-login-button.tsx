"use client";

import { KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { env } from "@/env";
import { ApiError } from "@/lib/api/client";
import { fetchSsoStatus, ssoStartUrl } from "@/lib/api/sso";

function SsoLoginButton() {
  const t = useTranslations("Auth.login");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (loading) {
      return;
    }

    const organizationSlug = slug.trim();

    if (organizationSlug.length === 0) {
      setError(t("ssoOrgRequired"));

      return;
    }

    setLoading(true);
    setError(null);

    try {
      const status = await fetchSsoStatus(organizationSlug);

      window.location.assign(
        ssoStartUrl(status.provider, organizationSlug, env.NEXT_PUBLIC_API_URL),
      );
    } catch (cause) {
      if (cause instanceof ApiError && cause.problem.code === "SSO_NOT_CONFIGURED") {
        setError(t("ssoNotFound"));
      } else {
        setError(t("ssoUnavailable"));
      }

      setLoading(false);
    }
  }

  return (
    <form className="space-y-2" onSubmit={(event) => void handleSubmit(event)}>
      <label htmlFor="sso-organization" className="text-sm font-medium">
        {t("ssoOrgLabel")}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="sso-organization"
          value={slug}
          autoComplete="organization"
          placeholder={t("ssoOrgPlaceholder")}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "sso-organization-error" : undefined}
          onChange={(event) => setSlug(event.target.value)}
        />
        <Button type="submit" variant="outline" disabled={loading}>
          <KeyRound aria-hidden="true" />
          {loading ? t("ssoWorking") : t("ssoContinue")}
        </Button>
      </div>
      {error ? (
        <p id="sso-organization-error" role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export { SsoLoginButton };
