"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { PasswordField } from "@/components/auth/password-field";
import { PasswordStrength } from "@/components/auth/password-strength";
import { useRedirectIfAuthenticated } from "@/components/auth/use-redirect-if-authenticated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
import { register, resendVerification } from "@/lib/auth/session";

function RegisterForm() {
  const t = useTranslations("Auth");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useRedirectIfAuthenticated();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (email.trim().length === 0 || password.length < 12) {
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
      await register({
        email: email.trim(),
        password,
        ...(name.trim().length > 0 ? { name: name.trim() } : {}),
      });
      setRegisteredEmail(email.trim());
      setSubmitting(false);
    } catch (cause) {
      setError(authErrorMessage(cause, t));
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!registeredEmail || resending) {
      return;
    }

    setResending(true);
    setNotice(null);

    try {
      await resendVerification(registeredEmail);
      setNotice(t("register.resendSuccess"));
    } catch (cause) {
      setError(authErrorMessage(cause, t));
    } finally {
      setResending(false);
    }
  }

  if (registeredEmail) {
    return (
      <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{t("register.successTitle")}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("register.successDescription", { email: registeredEmail })}
          </p>
        </div>
        <div className="mt-5 space-y-3">
          {error ? <FormAlert message={error} /> : null}
          {notice ? (
            <p role="status" className="text-sm text-success">
              {notice}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleResend}
            disabled={resending}
          >
            {resending ? t("register.submitting") : t("register.resend")}
          </Button>
          <Button asChild className="w-full">
            <Link href="/login">{t("register.login")}</Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("register.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("register.subtitle")}</p>
      </header>

      <div className="mt-5 space-y-4">
        {error ? <FormAlert message={error} /> : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <label htmlFor="register-name" className="text-sm font-medium">
              {t("common.name")}{" "}
              <span className="font-normal text-muted-foreground">({t("common.optional")})</span>
            </label>
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="register-email" className="text-sm font-medium">
              {t("common.email")}
            </label>
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <PasswordField
              label={t("common.password")}
              hint={t("register.passwordHint")}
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
            {submitting ? t("register.submitting") : t("register.submit")}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {t("register.hasAccount")}{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t("register.login")}
          </Link>
        </p>
      </div>
    </section>
  );
}

export { RegisterForm };
