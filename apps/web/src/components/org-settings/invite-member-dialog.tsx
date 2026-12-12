"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { RoleSelect } from "./role-select";
import { teamErrorMessage } from "./team-errors";

import type { TeamRole } from "@/lib/api/team";

interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actorRole: TeamRole;
  onInvite: (input: { email: string; role: TeamRole }) => Promise<unknown>;
  onInvited?: (email: string) => void;
}

function InviteMemberDialog({
  open,
  onOpenChange,
  actorRole,
  onInvite,
  onInvited,
}: InviteMemberDialogProps) {
  const t = useTranslations("Team");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("member");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const roleOptions: TeamRole[] =
    actorRole === "owner" ? ["owner", "admin", "member", "viewer"] : ["member", "viewer"];

  function reset(): void {
    setEmail("");
    setRole("member");
    setError(null);
    setSubmitting(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (email.trim().length === 0) {
      setError(t("errors.VALIDATION_ERROR"));

      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onInvite({ email: email.trim(), role });
      onInvited?.(email.trim());
      reset();
      onOpenChange(false);
    } catch (cause) {
      setError(teamErrorMessage(cause, t));
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          reset();
        }

        onOpenChange(nextOpen);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("inviteTitle")}</DialogTitle>
          <DialogDescription>{t("inviteDescription")}</DialogDescription>
        </DialogHeader>

        {error ? <FormAlert message={error} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <label htmlFor="invite-email" className="text-sm font-medium">
              {t("email")}
            </label>
            <Input
              id="invite-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="invite-role" className="text-sm font-medium">
              {t("role")}
            </label>
            <RoleSelect
              id="invite-role"
              value={role}
              options={roleOptions}
              label={t("role")}
              onChange={setRole}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t("sending") : t("sendInvite")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { InviteMemberDialog };
