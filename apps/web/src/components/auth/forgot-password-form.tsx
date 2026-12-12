"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
import { forgotPassword } from "@/lib/auth/session";

function ForgotPasswordForm() {
  const t = useTranslations("Auth");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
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
      await forgotPassword(email.trim());
      setSent(true);
    } catch (cause) {
      setError(authErrorMessage(cause, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("forgot.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("forgot.subtitle")}</p>
      </header>

      <div className="mt-5 space-y-4">
        {error ? <FormAlert message={error} /> : null}

        {sent ? (
          <div className="space-y-4" role="status">
            <div className="space-y-1">
              <p className="font-medium">{t("forgot.successTitle")}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t("forgot.successDescription")}
              </p>
            </div>
            <Button asChild className="w-full">
              <Link href="/login">{t("forgot.backToLogin")}</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <label htmlFor="forgot-email" className="text-sm font-medium">
                {t("common.email")}
              </label>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t("forgot.submitting") : t("forgot.submit")}
            </Button>
          </form>
        )}

        {!sent ? (
          <p className="text-center text-sm">
            <Link href="/login" className="font-medium text-primary hover:underline">
              {t("forgot.backToLogin")}
            </Link>
          </p>
        ) : null}
      </div>
    </section>
  );
}

export { ForgotPasswordForm };
