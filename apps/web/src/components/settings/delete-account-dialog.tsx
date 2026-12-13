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
import { useAccountDeletion } from "@/lib/privacy/use-privacy";

function DeleteAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("Privacy");
  const deletion = useAccountDeletion();
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (confirmation !== t("delete.confirmWord")) {
      setError(t("delete.confirmError"));
      return;
    }

    if (!password && code.length !== 6) {
      setError(t("delete.confirmRequired"));
      return;
    }

    setError(null);

    try {
      await deletion.request.mutateAsync({
        ...(password ? { password } : {}),
        ...(code ? { code } : {}),
        ...(reason ? { reason } : {}),
      });
      onOpenChange(false);
      setConfirmation("");
      setPassword("");
      setCode("");
      setReason("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("errors.generic"));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("delete.title")}</DialogTitle>
          <DialogDescription>{t("delete.description")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(event) => void handleSubmit(event)}>
          <div className="rounded-md border border-danger/30 bg-danger/5 p-3 text-sm">
            {t("delete.consequences")}
          </div>
          <div className="space-y-1">
            <label htmlFor="delete-confirmation" className="text-sm font-medium">
              {t("delete.confirmLabel", { word: t("delete.confirmWord") })}
            </label>
            <Input
              id="delete-confirmation"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="delete-password" className="text-sm font-medium">
              {t("delete.password")}
            </label>
            <Input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="delete-code" className="text-sm font-medium">
              {t("delete.code")}
            </label>
            <Input
              id="delete-code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="delete-reason" className="text-sm font-medium">
              {t("delete.reason")}
            </label>
            <textarea
              id="delete-reason"
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              className="min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          {error ? <FormAlert message={error} /> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={deletion.request.isPending}>
              {deletion.request.isPending ? t("delete.pending") : t("delete.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { DeleteAccountDialog };
