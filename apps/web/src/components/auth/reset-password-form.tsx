"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { PasswordField } from "@/components/auth/password-field";
import { PasswordStrength } from "@/components/auth/password-strength";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
import { resetPassword } from "@/lib/auth/session";

function ResetPasswordForm({ token }: { token: string | null }) {
  const t = useTranslations("Auth");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting || !token) {
      return;
    }

    if (password.length < 12) {
      setError(t("errors.VALIDATION_ERROR"));

      return;
    }

    if (password !== confirmation) {
      setError(t("common.mismatch"));

      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (cause) {
      setError(authErrorMessage(cause, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {done ? t("reset.successTitle") : t("reset.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {done ? t("reset.successDescription") : t("reset.subtitle")}
        </p>
      </header>

      <div className="mt-5 space-y-4">
        {!token ? <FormAlert message={t("reset.missingToken")} /> : null}
        {error ? <FormAlert message={error} /> : null}

        {done ? (
          <Button asChild className="w-full">
            <Link href="/login">{t("reset.backToLogin")}</Link>
          </Button>
        ) : token ? (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <PasswordField
                label={t("common.password")}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <PasswordStrength password={password} />
            </div>

            <PasswordField
              label={t("common.confirmPassword")}
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t("reset.submitting") : t("reset.submit")}
            </Button>
          </form>
        ) : (
          <Button asChild className="w-full">
            <Link href="/forgot-password">{t("forgot.backToLogin")}</Link>
          </Button>
        )}
      </div>
    </section>
  );
}

export { ResetPasswordForm };
