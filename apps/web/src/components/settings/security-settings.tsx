"use client";

import { KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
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
import {
  disableTwoFactor,
  fetchTwoFactorStatus,
  regenerateRecoveryCodes,
  requestTwoFactorEnrollment,
  verifyTwoFactorEnrollment,
  type TwoFactorEnrollment,
} from "@/lib/api/two-factor";
import { getAccessToken } from "@/lib/auth/session";
import { useUserProfile } from "@/lib/settings/use-settings";

function RecoveryCodes({ codes }: { codes: string[] }) {
  const t = useTranslations("Security");

  return (
    <div className="space-y-3 rounded-md border border-warning/40 bg-warning/5 p-4">
      <div className="space-y-1">
        <h3 className="font-semibold">{t("recoveryCodes.title")}</h3>
        <p className="text-sm text-muted-foreground">{t("recoveryCodes.description")}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
        {codes.map((code) => (
          <li key={code} className="rounded bg-card px-2 py-1">
            {code}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          void navigator.clipboard?.writeText(codes.join("\n"));
          toast.success(t("recoveryCodes.copied"));
        }}
      >
        {t("recoveryCodes.copy")}
      </Button>
    </div>
  );
}

function SecuritySettings() {
  const t = useTranslations("Security");
  const queryClient = useQueryClient();
  const profile = useUserProfile();
  const [enrollment, setEnrollment] = useState<TwoFactorEnrollment | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [regenerateCode, setRegenerateCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [disableOpen, setDisableOpen] = useState(false);
  const token = getAccessToken();
  const statusQuery = useQuery({
    queryKey: ["two-factor", "status"],
    queryFn: () => fetchTwoFactorStatus(token ?? ""),
    enabled: Boolean(token) && Boolean(profile.profile),
  });
  const status = statusQuery.data;

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ["two-factor", "status"] });
    void profile.refetch();
  }

  const enroll = useMutation({
    mutationFn: () => requestTwoFactorEnrollment(token ?? ""),
    onSuccess: (result) => {
      setEnrollment(result);
      setCode("");
      setError(null);
    },
    onError: () => setError(t("errors.generic")),
  });

  const verify = useMutation({
    mutationFn: () => verifyTwoFactorEnrollment(token ?? "", code),
    onSuccess: (codes) => {
      setRecoveryCodes(codes);
      setEnrollment(null);
      setCode("");
      refresh();
      toast.success(t("enabledMessage"));
    },
    onError: () => setError(t("errors.invalidCode")),
  });

  const regenerate = useMutation({
    mutationFn: () => regenerateRecoveryCodes(token ?? "", regenerateCode),
    onSuccess: (codes) => {
      setRecoveryCodes(codes);
      setRegenerateCode("");
      refresh();
      toast.success(t("recoveryCodes.regenerated"));
    },
    onError: () => setError(t("errors.invalidCode")),
  });

  const disable = useMutation({
    mutationFn: () =>
      disableTwoFactor(token ?? "", {
        ...(disablePassword ? { password: disablePassword } : {}),
        ...(disableCode ? { code: disableCode } : {}),
      }),
    onSuccess: () => {
      setDisableOpen(false);
      setDisablePassword("");
      setDisableCode("");
      refresh();
      toast.success(t("disabledMessage"));
    },
    onError: () => setError(t("errors.invalidConfirmation")),
  });

  if (profile.isLoading || (Boolean(token) && statusQuery.isLoading)) {
    return <LoadingState label={t("loading")} rows={4} />;
  }

  if (profile.isError || statusQuery.isError) {
    return (
      <ErrorState
        title={t("errorTitle")}
        description={t("errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => void statusQuery.refetch()}
      />
    );
  }

  if (!profile.profile) {
    return <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />;
  }

  return (
    <div className="max-w-2xl space-y-5">
      <header className="flex items-start gap-3">
        <span className="rounded-full bg-primary/10 p-2 text-primary">
          {status?.enabled ? (
            <ShieldCheck aria-hidden="true" className="size-5" />
          ) : (
            <ShieldOff aria-hidden="true" className="size-5" />
          )}
        </span>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
      </header>

      {error ? <FormAlert message={error} /> : null}

      {recoveryCodes ? <RecoveryCodes codes={recoveryCodes} /> : null}

      {status?.enabled ? (
        <div className="space-y-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{t("statusEnabled")}</p>
              <p className="text-sm text-muted-foreground">
                {t("recoveryRemaining", { count: status.recoveryCodesRemaining })}
              </p>
            </div>
            <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
              {t("active")}
            </span>
          </div>

          <div className="space-y-2">
            <label htmlFor="regenerate-code" className="text-sm font-medium">
              {t("regenerateLabel")}
            </label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="regenerate-code"
                inputMode="numeric"
                maxLength={6}
                value={regenerateCode}
                onChange={(event) =>
                  setRegenerateCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="max-w-40"
              />
              <Button
                type="button"
                variant="outline"
                disabled={regenerateCode.length !== 6 || regenerate.isPending}
                onClick={() => regenerate.mutate()}
              >
                {regenerate.isPending ? t("working") : t("regenerate")}
              </Button>
            </div>
          </div>

          <Button type="button" variant="destructive" onClick={() => setDisableOpen(true)}>
            {t("disable")}
          </Button>
        </div>
      ) : enrollment ? (
        <div className="space-y-4 rounded-lg border border-border bg-card p-4">
          <div className="space-y-1">
            <h3 className="font-semibold">{t("enrollment.title")}</h3>
            <p className="text-sm text-muted-foreground">{t("enrollment.description")}</p>
          </div>
          {enrollment.qrDataUrl ? (
            <img
              src={enrollment.qrDataUrl}
              alt={t("enrollment.qrAlt")}
              width={220}
              height={220}
              className="rounded-md border border-border bg-white p-2"
            />
          ) : null}
          <div className="space-y-1">
            <p className="text-sm font-medium">{t("enrollment.secretLabel")}</p>
            <code className="block break-all rounded bg-muted px-2 py-1 font-mono text-sm">
              {enrollment.secret}
            </code>
          </div>
          <div className="space-y-2">
            <label htmlFor="enrollment-code" className="text-sm font-medium">
              {t("enrollment.codeLabel")}
            </label>
            <Input
              id="enrollment-code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className="max-w-40"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={code.length !== 6 || verify.isPending}
              onClick={() => verify.mutate()}
            >
              {verify.isPending ? t("working") : t("enrollment.verify")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setEnrollment(null)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">{t("notEnabled")}</p>
          <Button type="button" onClick={() => enroll.mutate()} disabled={enroll.isPending}>
            <KeyRound aria-hidden="true" />
            {enroll.isPending ? t("working") : t("enable")}
          </Button>
        </div>
      )}

      <Dialog open={disableOpen} onOpenChange={setDisableOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("disableTitle")}</DialogTitle>
            <DialogDescription>{t("disableDescription")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="disable-password" className="text-sm font-medium">
                {t("disablePassword")}
              </label>
              <Input
                id="disable-password"
                type="password"
                autoComplete="current-password"
                value={disablePassword}
                onChange={(event) => setDisablePassword(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="disable-code" className="text-sm font-medium">
                {t("disableCode")}
              </label>
              <Input
                id="disable-code"
                inputMode="numeric"
                maxLength={6}
                value={disableCode}
                onChange={(event) =>
                  setDisableCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDisableOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={disable.isPending || (!disablePassword && disableCode.length !== 6)}
              onClick={() => disable.mutate()}
            >
              {disable.isPending ? t("working") : t("disable")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { SecuritySettings };
