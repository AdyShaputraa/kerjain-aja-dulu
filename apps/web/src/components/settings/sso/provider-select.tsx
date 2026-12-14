"use client";

import { useTranslations } from "next-intl";

import type { SsoProvider } from "@/lib/api/sso";

interface ProviderSelectProps {
  value: SsoProvider;
  onChange: (value: SsoProvider) => void;
  disabled?: boolean;
}

const PROVIDERS: SsoProvider[] = ["oidc", "saml"];

function ProviderSelect({ value, onChange, disabled = false }: ProviderSelectProps) {
  const t = useTranslations("Settings.sso");

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium">{t("providerLabel")}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {PROVIDERS.map((provider) => (
          <label
            key={provider}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3 has-checked:border-primary has-checked:bg-primary/5 has-disabled:cursor-not-allowed has-disabled:opacity-60"
          >
            <input
              type="radio"
              name="sso-provider"
              value={provider}
              checked={value === provider}
              onChange={() => onChange(provider)}
              className="mt-1 size-4 accent-primary"
            />
            <span className="space-y-0.5">
              <span className="block text-sm font-medium">
                {provider === "oidc" ? t("providerOidc") : t("providerSaml")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {provider === "oidc" ? t("providerOidcHint") : t("providerSamlHint")}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export { ProviderSelect };
