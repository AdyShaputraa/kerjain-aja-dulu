"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { authErrorMessage } from "@/lib/auth/errors";
import { resendVerification, verifyEmail } from "@/lib/auth/session";

type VerifyStatus = "verifying" | "success" | "error";

function VerifyEmail({ token }: { token: string | null }) {
  const t = useTranslations("Auth");
  const [status, setStatus] = useState<VerifyStatus>(token ? "verifying" : "error");
  const [error, setError] = useState<string | null>(token ? null : t("verify.missingToken"));
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) {
      return;
    }

    started.current = true;

    verifyEmail(token)
      .then(() => setStatus("success"))
      .catch((cause: unknown) => {
        setStatus("error");
        setError(authErrorMessage(cause, t));
      });
  }, [token, t]);

  async function handleResend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (resending || email.trim().length === 0) {
      return;
    }

    setResending(true);
    setNotice(null);

    try {
      await resendVerification(email.trim());
      setNotice(t("verify.resendSuccess"));
    } catch (cause) {
      setError(authErrorMessage(cause, t));
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {status === "success" ? t("verify.successTitle") : t("verify.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {status === "success"
            ? t("verify.successDescription")
            : status === "verifying"
              ? t("verify.verifying")
              : t("verify.errorDescription")}
        </p>
      </header>

      <div className="mt-5 space-y-4">
        {status === "verifying" ? (
          <div role="status" aria-live="polite" className="flex items-center gap-2 text-sm">
            <span className="size-4 animate-spin rounded-full border-2 border-muted border-t-primary" />
            {t("verify.verifying")}
          </div>
        ) : null}

        {status === "error" ? (
          <>
            <FormAlert message={error ?? t("verify.errorDescription")} />
            <form onSubmit={handleResend} className="space-y-4" noValidate>
              <div className="space-y-2">
                <label htmlFor="verify-email" className="text-sm font-medium">
                  {t("verify.emailLabel")}
                </label>
                <Input
                  id="verify-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" variant="outline" className="w-full" disabled={resending}>
                {resending ? t("verify.resending") : t("verify.resend")}
              </Button>
            </form>
            {notice ? (
              <p role="status" className="text-sm text-success">
                {notice}
              </p>
            ) : null}
          </>
        ) : null}

        {status === "success" ? (
          <Button asChild className="w-full">
            <Link href="/login">{t("verify.login")}</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export { VerifyEmail };
