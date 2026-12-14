"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/org-settings/confirm-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { ProviderSelect } from "@/components/settings/sso/provider-select";
import { MetadataUpload } from "@/components/settings/sso/metadata-upload";
import { RoleMappingTable } from "@/components/settings/sso/role-mapping-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import type { SsoMappedRole, SsoProvider, SsoRoleRule, UpdateSsoConfigInput } from "@/lib/api/sso";
import { useSsoSettings, useSsoSettingsMutations } from "@/lib/settings/use-sso-settings";

function fieldError(error: unknown, t: (key: string) => string): string {
  if (error instanceof ApiError) {
    const first = error.problem.errors?.[0];

    if (first?.message) {
      return first.message;
    }

    return error.problem.detail.length > 0 ? error.problem.detail : t("errors.generic");
  }

  return t("errors.generic");
}

function SsoSettingsForm() {
  const t = useTranslations("Settings.sso");
  const { role, config, isLoading, isError, error, refetch } = useSsoSettings();
  const mutations = useSsoSettingsMutations();
  const locked = config?.enforced === true;
  const [provider, setProvider] = useState<SsoProvider>("oidc");
  const [enabled, setEnabled] = useState(false);
  const [enforced, setEnforced] = useState(false);
  const [issuer, setIssuer] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [metadataUrl, setMetadataUrl] = useState("");
  const [ssoUrl, setSsoUrl] = useState("");
  const [certificate, setCertificate] = useState("");
  const [emailAttribute, setEmailAttribute] = useState("email");
  const [nameAttribute, setNameAttribute] = useState("name");
  const [roleClaim, setRoleClaim] = useState("groups");
  const [rules, setRules] = useState<SsoRoleRule[]>([]);
  const [defaultRole, setDefaultRole] = useState<SsoMappedRole | "">("");
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!config) {
      return;
    }

    setProvider(config.provider);
    setEnabled(config.enabled);
    setEnforced(config.enforced);
    setIssuer(config.issuer ?? "");
    setClientId(config.clientId ?? "");
    setMetadataUrl(config.metadataUrl ?? "");
    setSsoUrl(config.ssoUrl ?? "");
    setCertificate(config.certificate ?? "");
    setEmailAttribute(config.attributeMapping.email);
    setNameAttribute(config.attributeMapping.name);
    setRoleClaim(config.roleMapping.claim);
    setRules(config.roleMapping.rules);
    setDefaultRole(config.roleMapping.defaultRole ?? "");
  }, [config]);

  if (role && role !== "owner") {
    return <ErrorState title={t("ownerOnlyTitle")} description={t("ownerOnlyDescription")} />;
  }

  if (isLoading) {
    return <LoadingState label={t("loading")} rows={6} />;
  }

  const notConfigured =
    !config && (!isError || (error instanceof ApiError && error.status === 404));

  if (isError && !notConfigured) {
    return (
      <ErrorState
        title={t("errorTitle")}
        description={fieldError(error, t)}
        retryLabel={t("retry")}
        onRetry={() => void refetch()}
      />
    );
  }

  function buildInput(extra: Partial<UpdateSsoConfigInput> = {}): UpdateSsoConfigInput {
    const input: UpdateSsoConfigInput = {
      provider,
      enabled,
      enforced,
      attributeMapping: {
        email: emailAttribute.trim(),
        name: nameAttribute.trim(),
      },
      roleMapping: {
        claim: roleClaim.trim(),
        rules: rules
          .map((rule) => ({ ...rule, value: rule.value.trim() }))
          .filter((rule) => rule.value.length > 0),
        ...(defaultRole ? { defaultRole } : {}),
      },
      ...extra,
    };

    if (provider === "oidc") {
      if (issuer.trim()) {
        input.issuer = issuer.trim();
      }

      if (clientId.trim()) {
        input.clientId = clientId.trim();
      }

      if (clientSecret.length > 0) {
        input.clientSecret = clientSecret;
      }
    } else {
      if (issuer.trim()) {
        input.issuer = issuer.trim();
      }

      if (metadataUrl.trim()) {
        input.metadataUrl = metadataUrl.trim();
      }

      if (ssoUrl.trim()) {
        input.ssoUrl = ssoUrl.trim();
      }

      if (certificate.trim()) {
        input.certificate = certificate.trim();
      }
    }

    return input;
  }

  async function save(extra: Partial<UpdateSsoConfigInput> = {}): Promise<void> {
    setFormError(null);
    setStatus("");

    try {
      const input = buildInput(extra);

      if (provider === "oidc" && !config?.hasClientSecret && clientSecret.length === 0) {
        setFormError(t("secretRequired"));
        return;
      }

      await mutations.update.mutateAsync(input);
      setClientSecret("");
      setStatus(t("saved"));
      toast.success(t("saved"));
    } catch (cause) {
      setFormError(fieldError(cause, t));
    }
  }

  async function testConnection(): Promise<void> {
    setFormError(null);
    setStatus("");

    try {
      const result = await mutations.test.mutateAsync();

      if (result.status === "success") {
        setStatus(t("testSuccess"));
        toast.success(t("testSuccess"));
      } else {
        setFormError(result.message);
        toast.error(t("testFailed"));
      }
    } catch (cause) {
      setFormError(fieldError(cause, t));
    }
  }

  function handleEnforcementChange(next: boolean): void {
    if (next && !config?.enforced) {
      setConfirmOpen(true);

      return;
    }

    setEnforced(next);
  }

  const testResult = mutations.test.data;

  return (
    <>
      {notConfigured ? (
        <div className="mb-6">
          <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />
        </div>
      ) : null}

      <form
        className="max-w-3xl space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div>
          <h2 className="text-lg font-semibold">{t("heading")}</h2>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
          <label className="flex min-h-11 items-center justify-between gap-3">
            <span className="space-y-0.5">
              <span className="block text-sm font-medium">{t("enabled")}</span>
              <span className="block text-xs text-muted-foreground">{t("enabledHint")}</span>
            </span>
            <input
              type="checkbox"
              checked={enabled}
              disabled={locked}
              onChange={(event) => setEnabled(event.target.checked)}
              className="size-5 accent-primary"
            />
          </label>
          <label className="flex min-h-11 items-center justify-between gap-3 border-t border-border pt-3">
            <span className="space-y-0.5">
              <span className="block text-sm font-medium">{t("enforced")}</span>
              <span className="block text-xs text-muted-foreground">{t("enforcedHint")}</span>
            </span>
            <input
              type="checkbox"
              checked={enforced}
              onChange={(event) => handleEnforcementChange(event.target.checked)}
              className="size-5 accent-primary"
            />
          </label>
        </div>

        {locked ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            {t("enforcementLocked")}
          </p>
        ) : null}

        <ProviderSelect value={provider} onChange={setProvider} disabled={locked} />

        {provider === "oidc" ? (
          <fieldset className="space-y-4" disabled={locked}>
            <legend className="text-sm font-semibold">{t("oidcHeading")}</legend>
            <div className="space-y-2">
              <label htmlFor="sso-issuer" className="text-sm font-medium">
                {t("issuer")}
              </label>
              <Input
                id="sso-issuer"
                value={issuer}
                placeholder="https://login.microsoftonline.com/{tenant}/v2.0"
                onChange={(event) => setIssuer(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("issuerHint")}</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="sso-client-id" className="text-sm font-medium">
                {t("clientId")}
              </label>
              <Input
                id="sso-client-id"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="sso-client-secret" className="text-sm font-medium">
                {t("clientSecret")}
              </label>
              <Input
                id="sso-client-secret"
                type="password"
                autoComplete="new-password"
                value={clientSecret}
                placeholder={
                  config?.hasClientSecret ? t("clientSecretStored") : t("clientSecretPlaceholder")
                }
                onChange={(event) => setClientSecret(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("clientSecretHint")}</p>
            </div>
          </fieldset>
        ) : (
          <fieldset className="space-y-4" disabled={locked}>
            <legend className="text-sm font-semibold">{t("samlHeading")}</legend>
            <div className="space-y-2">
              <label htmlFor="sso-saml-issuer" className="text-sm font-medium">
                {t("samlIssuer")}
              </label>
              <Input
                id="sso-saml-issuer"
                value={issuer}
                placeholder="https://idp.example.com/metadata"
                onChange={(event) => setIssuer(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("samlIssuerHint")}</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="sso-metadata-url" className="text-sm font-medium">
                {t("metadataUrl")}
              </label>
              <Input
                id="sso-metadata-url"
                value={metadataUrl}
                placeholder="https://idp.example.com/app/metadata"
                onChange={(event) => setMetadataUrl(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t("metadataUrlHint")}</p>
            </div>
            <MetadataUpload
              disabled={locked}
              onParsed={(metadata) => {
                if (metadata.entityId) {
                  setIssuer(metadata.entityId);
                }

                if (metadata.ssoUrl) {
                  setSsoUrl(metadata.ssoUrl);
                }

                if (metadata.certificate) {
                  setCertificate(metadata.certificate);
                }
              }}
            />
            <div className="space-y-2">
              <label htmlFor="sso-url" className="text-sm font-medium">
                {t("ssoUrl")}
              </label>
              <Input
                id="sso-url"
                value={ssoUrl}
                placeholder="https://idp.example.com/sso"
                onChange={(event) => setSsoUrl(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="sso-certificate" className="text-sm font-medium">
                {t("certificate")}
              </label>
              <textarea
                id="sso-certificate"
                value={certificate}
                rows={4}
                onChange={(event) => setCertificate(event.target.value)}
                className="w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-xs focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-xs text-muted-foreground">{t("certificateHint")}</p>
            </div>
          </fieldset>
        )}

        <section className="space-y-3" aria-labelledby="sso-attributes-heading">
          <div>
            <h3 id="sso-attributes-heading" className="text-sm font-semibold">
              {t("attributeMapping")}
            </h3>
            <p className="text-xs text-muted-foreground">{t("attributeMappingDescription")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="sso-email-attribute" className="text-sm font-medium">
                {t("emailAttribute")}
              </label>
              <Input
                id="sso-email-attribute"
                value={emailAttribute}
                disabled={locked}
                onChange={(event) => setEmailAttribute(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="sso-name-attribute" className="text-sm font-medium">
                {t("nameAttribute")}
              </label>
              <Input
                id="sso-name-attribute"
                value={nameAttribute}
                disabled={locked}
                onChange={(event) => setNameAttribute(event.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="space-y-3" aria-labelledby="sso-role-claim-heading">
          <div>
            <h3 id="sso-role-claim-heading" className="text-sm font-semibold">
              {t("roleClaim")}
            </h3>
            <p className="text-xs text-muted-foreground">{t("roleClaimHint")}</p>
          </div>
          <div className="max-w-sm space-y-2">
            <label htmlFor="sso-role-claim" className="text-sm font-medium">
              {t("roleClaimLabel")}
            </label>
            <Input
              id="sso-role-claim"
              value={roleClaim}
              disabled={locked}
              onChange={(event) => setRoleClaim(event.target.value)}
            />
          </div>
        </section>

        <RoleMappingTable
          rules={rules}
          onChange={setRules}
          defaultRole={defaultRole}
          onDefaultRoleChange={setDefaultRole}
          disabled={locked}
        />

        {formError ? (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <p role="status" aria-live="polite" className="text-sm text-success">
          {status}
        </p>

        {testResult ? (
          <div className="rounded-lg border border-border bg-card p-3 text-sm">
            <p className={testResult.status === "success" ? "text-success" : "text-danger"}>
              {testResult.status === "success" ? t("testSuccess") : testResult.message}
            </p>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {testResult.checks.map((check) => (
                <li key={check.name}>
                  {check.ok ? "✓" : "✗"} {check.name}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={mutations.update.isPending}>
            {mutations.update.isPending ? t("saving") : t("save")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!config || mutations.test.isPending || locked}
            onClick={() => void testConnection()}
          >
            {mutations.test.isPending ? t("testing") : t("test")}
          </Button>
          {config?.testedAt ? (
            <span className="text-xs text-muted-foreground">
              {t("lastTested", { date: new Date(config.testedAt).toLocaleString() })}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">{t("neverTested")}</span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("testHint")}</p>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("confirmEnforcementTitle")}
        description={t("confirmEnforcementDescription")}
        confirmLabel={t("confirmEnforcement")}
        pendingLabel={t("saving")}
        pending={mutations.update.isPending}
        onConfirm={async () => {
          setEnforced(true);
          await save({ enforced: true, confirmEnforcement: true });
          setConfirmOpen(false);
        }}
      />
    </>
  );
}

export { SsoSettingsForm };
