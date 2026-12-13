"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authErrorMessage } from "@/lib/auth/errors";
import { completeTwoFactorLogin } from "@/lib/auth/session";

interface TwoFactorChallengeProps {
  challengeToken: string;
  onSuccess: () => void;
  onCancel: () => void;
}

function TwoFactorChallenge({ challengeToken, onSuccess, onCancel }: TwoFactorChallengeProps) {
  const t = useTranslations("Auth");
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await completeTwoFactorLogin(challengeToken, useRecoveryCode ? { recoveryCode } : { code });
      onSuccess();
    } catch (cause) {
      setError(authErrorMessage(cause, t));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("twoFactor.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("twoFactor.subtitle")}</p>
      </header>

      {error ? <FormAlert message={error} /> : null}

      <div className="space-y-2">
        <label htmlFor="two-factor-code" className="text-sm font-medium">
          {useRecoveryCode ? t("twoFactor.recoveryCode") : t("twoFactor.code")}
        </label>
        <Input
          id="two-factor-code"
          autoFocus
          name={useRecoveryCode ? "recoveryCode" : "code"}
          inputMode={useRecoveryCode ? "text" : "numeric"}
          autoComplete={useRecoveryCode ? "one-time-code" : "one-time-code"}
          autoCapitalize={useRecoveryCode ? "characters" : "off"}
          value={useRecoveryCode ? recoveryCode : code}
          maxLength={useRecoveryCode ? 9 : 6}
          onChange={(event) =>
            useRecoveryCode
              ? setRecoveryCode(event.target.value.toUpperCase())
              : setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
          }
          required
        />
        <p className="text-xs text-muted-foreground">{t("twoFactor.hint")}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="text-sm font-medium text-primary hover:underline"
          onClick={() => {
            setUseRecoveryCode((current) => !current);
            setError(null);
          }}
        >
          {useRecoveryCode ? t("twoFactor.useCode") : t("twoFactor.useRecoveryCode")}
        </button>
        <button
          type="button"
          className="text-sm font-medium text-muted-foreground hover:underline"
          onClick={onCancel}
        >
          {t("twoFactor.back")}
        </button>
      </div>

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? t("twoFactor.submitting") : t("twoFactor.submit")}
      </Button>
    </form>
  );
}

export { TwoFactorChallenge };
