"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/org-settings/confirm-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchInvitations } from "@/lib/api/team";
import {
  useOrganizationSettings,
  useOrganizationSettingsMutations,
} from "@/lib/settings/use-settings";

const DOMAIN_PATTERN = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

function OrganizationSettings() {
  const t = useTranslations("Settings");
  const { organization, membership, isLoading, isError, refetch } = useOrganizationSettings();
  const mutations = useOrganizationSettingsMutations();
  const organizationId = membership?.organizationId;
  const canManage = membership?.role === "owner";
  const [name, setName] = useState("");
  const [domains, setDomains] = useState<string[]>([]);
  const [defaultRole, setDefaultRole] = useState<"admin" | "member" | "viewer">("member");
  const [domainInput, setDomainInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [removeDomain, setRemoveDomain] = useState<string | null>(null);
  const invitationsQuery = useQuery({
    queryKey: ["team", "invitations", organizationId],
    queryFn: () => fetchInvitations(organizationId ?? ""),
    enabled: Boolean(organizationId) && canManage,
  });

  useEffect(() => {
    if (!organization) {
      return;
    }

    setName(organization.name);
    setDomains(organization.allowedEmailDomains);
    setDefaultRole(organization.defaultRole === "owner" ? "member" : organization.defaultRole);
  }, [organization]);

  if (isLoading) {
    return <LoadingState label={t("organization.loading")} rows={5} />;
  }

  if (isError) {
    return (
      <ErrorState
        title={t("organization.errorTitle")}
        description={t("organization.errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!organization) {
    return (
      <EmptyState
        title={t("organization.emptyTitle")}
        description={t("organization.emptyDescription")}
        action={<Button onClick={() => void refetch()}>{t("retry")}</Button>}
      />
    );
  }

  const dirty =
    name.trim() !== organization.name ||
    defaultRole !== organization.defaultRole ||
    domains.join(",") !== organization.allowedEmailDomains.join(",");

  function addDomain(): void {
    const value = domainInput.trim().toLowerCase();

    setFormError(null);

    if (!DOMAIN_PATTERN.test(value)) {
      setFormError(t("organization.invalidDomain"));
      return;
    }

    if (domains.includes(value)) {
      setFormError(t("organization.duplicateDomain"));
      return;
    }

    setDomains([...domains, value]);
    setDomainInput("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    if (name.trim().length === 0) {
      setFormError(t("organization.nameRequired"));
      return;
    }

    try {
      await mutations.updateOrganization.mutateAsync({
        name: name.trim(),
        allowedEmailDomains: domains,
        defaultRole,
      });
      setStatus(t("organization.saved"));
      toast.success(t("organization.saved"));
    } catch (cause) {
      setFormError(cause instanceof Error && cause.message ? cause.message : t("errors.generic"));
    }
  }

  const pendingWarning =
    removeDomain !== null &&
    (invitationsQuery.data ?? []).some((invitation) =>
      invitation.email.toLowerCase().endsWith(`@${removeDomain}`),
    );

  return (
    <>
      <form className="max-w-3xl space-y-6" onSubmit={(event) => void handleSubmit(event)}>
        <div>
          <h2 className="text-lg font-semibold">{t("organization.heading")}</h2>
          <p className="text-sm text-muted-foreground">{t("organization.description")}</p>
          {!canManage ? (
            <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              {t("organization.readOnly")}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label htmlFor="organization-name" className="text-sm font-medium">
            {t("organization.name")}
          </label>
          <Input
            id="organization-name"
            value={name}
            readOnly={!canManage}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="organization-slug" className="text-sm font-medium">
            {t("organization.slug")}
          </label>
          <Input id="organization-slug" value={organization.slug} readOnly disabled />
          <p className="text-xs text-muted-foreground">{t("organization.slugHint")}</p>
        </div>

        <div className="space-y-2">
          <label htmlFor="organization-default-role" className="text-sm font-medium">
            {t("organization.defaultRole")}
          </label>
          <select
            id="organization-default-role"
            value={defaultRole}
            disabled={!canManage}
            onChange={(event) =>
              setDefaultRole(event.target.value as "admin" | "member" | "viewer")
            }
            className="h-11 w-full max-w-xs rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <option value="admin">{t("roles.admin")}</option>
            <option value="member">{t("roles.member")}</option>
            <option value="viewer">{t("roles.viewer")}</option>
          </select>
        </div>

        <section className="space-y-3" aria-labelledby="allowed-domains-heading">
          <div>
            <h3 id="allowed-domains-heading" className="text-sm font-semibold">
              {t("organization.domains")}
            </h3>
            <p className="text-xs text-muted-foreground">{t("organization.domainsDescription")}</p>
          </div>

          {domains.length === 0 ? (
            <EmptyState
              title={t("organization.domainsEmptyTitle")}
              description={t("organization.domainsEmptyDescription")}
            />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {domains.map((domain) => (
                <li
                  key={domain}
                  className="flex min-h-11 items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="text-sm">@{domain}</span>
                  {canManage ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("organization.removeDomain", { domain })}
                      onClick={() => setRemoveDomain(domain)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {canManage ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-2">
                <label htmlFor="domain-input" className="text-sm font-medium">
                  {t("organization.addDomain")}
                </label>
                <Input
                  id="domain-input"
                  value={domainInput}
                  placeholder="example.com"
                  onChange={(event) => setDomainInput(event.target.value)}
                />
              </div>
              <Button type="button" variant="outline" onClick={addDomain}>
                <Plus aria-hidden="true" />
                {t("organization.addDomainAction")}
              </Button>
            </div>
          ) : null}
        </section>

        {formError ? (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <p role="status" aria-live="polite" className="text-sm text-success">
          {status}
        </p>

        {canManage ? (
          <Button type="submit" disabled={!dirty || mutations.updateOrganization.isPending}>
            {mutations.updateOrganization.isPending ? t("saving") : t("save")}
          </Button>
        ) : null}
      </form>

      <ConfirmDialog
        open={removeDomain !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveDomain(null);
          }
        }}
        title={t("organization.removeDomainTitle")}
        description={
          pendingWarning
            ? t("organization.removeDomainWarning", { domain: removeDomain ?? "" })
            : t("organization.removeDomainDescription", { domain: removeDomain ?? "" })
        }
        confirmLabel={t("organization.removeDomainConfirm")}
        pendingLabel={t("saving")}
        destructive
        onConfirm={async () => {
          setDomains((current) => current.filter((domain) => domain !== removeDomain));
          setRemoveDomain(null);
        }}
      />
    </>
  );
}

export { OrganizationSettings };
