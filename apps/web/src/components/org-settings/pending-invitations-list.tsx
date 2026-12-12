"use client";

import { Mail, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { ConfirmDialog } from "./confirm-dialog";
import { teamErrorMessage } from "./team-errors";

import type { PendingInvitation } from "@/lib/api/team";

interface PendingInvitationsListProps {
  invitations: PendingInvitation[];
  onRevoke: (invitationId: string) => Promise<void>;
  onRevoked?: (invitation: PendingInvitation) => void;
}

function PendingInvitationsList({ invitations, onRevoke, onRevoked }: PendingInvitationsListProps) {
  const t = useTranslations("Team");
  const format = useFormatter();
  const [selected, setSelected] = useState<PendingInvitation | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(): Promise<void> {
    if (!selected || pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await onRevoke(selected.id);
      onRevoked?.(selected);
      setSelected(null);
    } catch (cause) {
      setError(teamErrorMessage(cause, t));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="pending-invitations-heading" className="space-y-3">
      <h2 id="pending-invitations-heading" className="text-lg font-semibold tracking-tight">
        {t("pendingHeading")}
      </h2>

      {invitations.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          {t("pendingEmpty")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card shadow-soft">
          {invitations.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"
                >
                  <Mail className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{invitation.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {t(`roles.${invitation.role}`)} ·{" "}
                    {t("expiresAt", {
                      date: format.dateTime(new Date(invitation.expiresAt), {
                        dateStyle: "medium",
                      }),
                    })}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setError(null);
                  setSelected(invitation);
                }}
              >
                <X aria-hidden="true" />
                {t("revoke")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setError(null);
          }
        }}
        title={t("revokeTitle")}
        description={t("revokeDescription", { email: selected?.email ?? "" })}
        confirmLabel={t("confirmRevoke")}
        pendingLabel={t("revoking")}
        pending={pending}
        error={error}
        onConfirm={handleConfirm}
      />
    </section>
  );
}

export { PendingInvitationsList };
