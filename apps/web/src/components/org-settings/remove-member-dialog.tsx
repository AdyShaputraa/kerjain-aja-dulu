"use client";

import { useTranslations } from "next-intl";

import { ConfirmDialog } from "./confirm-dialog";

import type { TeamMember } from "@/lib/api/team";

interface RemoveMemberDialogProps {
  member: TeamMember | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (member: TeamMember) => Promise<void>;
  pending?: boolean;
  error?: string | null;
}

function RemoveMemberDialog({
  member,
  onOpenChange,
  onConfirm,
  pending,
  error,
}: RemoveMemberDialogProps) {
  const t = useTranslations("Team");
  const name = member?.name ?? member?.email ?? "";

  return (
    <ConfirmDialog
      open={member !== null}
      onOpenChange={onOpenChange}
      title={t("removeTitle")}
      description={t("removeDescription", { name })}
      confirmLabel={t("confirmRemove")}
      pendingLabel={t("removing")}
      destructive
      pending={pending}
      error={error}
      onConfirm={async () => {
        if (member) {
          await onConfirm(member);
        }
      }}
    />
  );
}

export { RemoveMemberDialog };
