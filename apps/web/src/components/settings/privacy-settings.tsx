"use client";

import { ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { EmptyState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useAccountDeletion } from "@/lib/privacy/use-privacy";
import { useUserProfile } from "@/lib/settings/use-settings";

import { DeleteAccountDialog } from "./delete-account-dialog";
import { ExportRequestCard } from "./export-request-card";
import { RetentionInfo } from "./retention-info";

function PrivacySettings() {
  const t = useTranslations("Privacy");
  const profile = useUserProfile();
  const deletion = useAccountDeletion();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const role = profile.membership?.role ?? "viewer";
  const canViewRetention = role === "owner" || role === "admin";
  const canEditRetention = role === "owner";

  if (profile.isLoading) {
    return <LoadingState label={t("loading")} rows={5} />;
  }

  if (!profile.profile) {
    return <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />;
  }

  async function cancelDeletion(): Promise<void> {
    setError(null);

    try {
      await deletion.cancel.mutateAsync();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("errors.generic"));
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <header className="space-y-1">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </header>

      {deletion.deletion?.status === "pending" ? (
        <div className="space-y-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
          <div className="flex items-start gap-2">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 text-warning" />
            <div className="space-y-1">
              <p className="font-medium">{t("delete.pendingTitle")}</p>
              <p className="text-sm text-muted-foreground">
                {t("delete.pendingDescription", {
                  date: new Intl.DateTimeFormat(undefined, {
                    dateStyle: "long",
                  }).format(new Date(deletion.deletion.scheduledFor)),
                })}
              </p>
            </div>
          </div>
          {error ? <FormAlert message={error} /> : null}
          <Button
            type="button"
            variant="outline"
            disabled={deletion.cancel.isPending}
            onClick={() => void cancelDeletion()}
          >
            {deletion.cancel.isPending ? t("working") : t("delete.cancel")}
          </Button>
        </div>
      ) : null}

      <ExportRequestCard />
      <RetentionInfo canEdit={canEditRetention} />
      {!canViewRetention ? (
        <p className="text-sm text-muted-foreground">{t("retention.memberDescription")}</p>
      ) : null}

      <section className="space-y-3 rounded-lg border border-danger/30 p-4">
        <div className="space-y-1">
          <h2 className="font-semibold text-danger">{t("delete.sectionTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("delete.sectionDescription")}</p>
        </div>
        <Button
          type="button"
          variant="destructive"
          disabled={deletion.deletion?.status === "pending"}
          onClick={() => setDeleteOpen(true)}
        >
          {t("delete.open")}
        </Button>
      </section>

      <p className="text-sm text-muted-foreground">
        <a
          href="https://github.com/AdyShaputraa/kerjain-aja-dulu/blob/main/docs/privacy/data-handling.md"
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary hover:underline"
        >
          {t("docsLink")}
        </a>
      </p>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  );
}

export { PrivacySettings };
