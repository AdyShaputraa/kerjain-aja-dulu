"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import { PasswordField } from "@/components/auth/password-field";
import { SsoLoginButton } from "@/components/auth/sso-login-button";
import { TwoFactorChallenge } from "@/components/auth/two-factor-challenge";
import { useRedirectIfAuthenticated } from "@/components/auth/use-redirect-if-authenticated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { cancelAccountDeletionWithCredentials } from "@/lib/api/privacy";
import { isTwoFactorRequired } from "@/lib/api/two-factor";
import { authErrorMessage, isKnownAuthErrorCode } from "@/lib/auth/errors";
import { login } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/navigation";

interface LoginFormProps {
  nextPath?: string | null;
  errorCode?: string | null;
}

function LoginForm({ nextPath, errorCode }: LoginFormProps = {}) {
  const t = useTranslations("Auth");
  const router = useRouter();
  const redirectTo = safeNextPath(nextPath);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(() =>
    isKnownAuthErrorCode(errorCode) ? t(`errors.${errorCode}`) : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [deletionPending, setDeletionPending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [status, setStatus] = useState("");

  useRedirectIfAuthenticated(redirectTo);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (email.trim().length === 0 || password.length === 0) {
      setError(t("errors.VALIDATION_ERROR"));

      return;
    }

    setSubmitting(true);
    setError(null);
    setDeletionPending(false);

    try {
      await login(email.trim(), password);
      router.replace(redirectTo);
    } catch (cause) {
      if (isTwoFactorRequired(cause)) {
        setChallengeToken(cause.challengeToken);
        setSubmitting(false);

        return;
      }

      if (cause instanceof ApiError && cause.problem.code === "ACCOUNT_DELETION_PENDING") {
        setDeletionPending(true);
      }

      setError(authErrorMessage(cause, t));
      setSubmitting(false);
    }
  }

  async function handleCancelDeletion(): Promise<void> {
    if (cancelling) {
      return;
    }

    setCancelling(true);
    setError(null);

    try {
      await cancelAccountDeletionWithCredentials({
        email: email.trim(),
        password,
      });
      setDeletionPending(false);
      setStatus(t("login.deletionCancelled"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("errors.generic"));
    } finally {
      setCancelling(false);
    }
  }

  if (challengeToken) {
    return (
      <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
        <TwoFactorChallenge
          challengeToken={challengeToken}
          onSuccess={() => router.replace(redirectTo)}
          onCancel={() => {
            setChallengeToken(null);
            setError(null);
          }}
        />
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("login.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("login.subtitle")}</p>
      </header>

      <div className="mt-5 space-y-4">
        {error ? <FormAlert message={error} /> : null}
        {deletionPending ? (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={cancelling}
            onClick={() => void handleCancelDeletion()}
          >
            {cancelling ? t("login.cancellingDeletion") : t("login.cancelDeletion")}
          </Button>
        ) : null}
        {status ? (
          <p role="status" className="text-sm text-success">
            {status}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <label htmlFor="login-email" className="text-sm font-medium">
              {t("common.email")}
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          <PasswordField
            label={t("common.password")}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-primary hover:underline"
            >
              {t("login.forgot")}
            </Link>
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t("login.submitting") : t("login.submit")}
          </Button>
        </form>

        <OAuthButtons />

        <SsoLoginButton />

        <p className="text-center text-sm text-muted-foreground">
          {t("login.noAccount")}{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            {t("login.register")}
          </Link>
        </p>
      </div>
    </section>
  );
}

export { LoginForm };
