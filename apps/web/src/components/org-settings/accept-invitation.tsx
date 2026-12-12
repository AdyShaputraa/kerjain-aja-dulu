"use client";

import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { PasswordField } from "@/components/auth/password-field";
import { LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { acceptInvitation, fetchInvitationDetails } from "@/lib/api/invitations";
import { getAccessToken, getSession } from "@/lib/auth/session";

interface AcceptInvitationProps {
  token: string | null;
}

function invitationError(
  error: unknown,
  t: ReturnType<typeof useTranslations<"Invitation">>,
): string {
  if (error instanceof ApiError) {
    const code = error.problem.code;

    if (code === "INVITATION_NOT_FOUND") {
      return t("errors.INVITATION_NOT_FOUND");
    }

    if (code === "INVITATION_EXPIRED") {
      return t("errors.INVITATION_EXPIRED");
    }

    if (code === "INVITATION_REVOKED") {
      return t("errors.INVITATION_REVOKED");
    }

    if (code === "INVITATION_ALREADY_ACCEPTED") {
      return t("errors.INVITATION_ALREADY_ACCEPTED");
    }

    if (code === "INVITATION_EMAIL_MISMATCH") {
      return t("errors.INVITATION_EMAIL_MISMATCH");
    }

    if (code === "SIGN_IN_REQUIRED") {
      return t("errors.SIGN_IN_REQUIRED");
    }

    if (code === "ACCOUNT_SETUP_REQUIRED") {
      return t("errors.ACCOUNT_SETUP_REQUIRED");
    }

    if (code === "ACCOUNT_DISABLED") {
      return t("errors.ACCOUNT_DISABLED");
    }

    if (code === "VALIDATION_ERROR") {
      return t("errors.VALIDATION_ERROR");
    }

    if (error.status === 0) {
      return t("errors.network");
    }
  }

  return t("errors.generic");
}

function AcceptInvitation({ token }: AcceptInvitationProps) {
  const t = useTranslations("Invitation");
  const format = useFormatter();
  const sessionQuery = useQuery({
    queryKey: ["invitation-session"],
    queryFn: getSession,
    retry: false,
  });
  const detailsQuery = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => fetchInvitationDetails(token ?? ""),
    enabled: typeof token === "string" && token.length > 0,
    retry: false,
  });
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(false);

  if (!token) {
    return (
      <section className="rounded-lg border border-border bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("missingToken")}</p>
      </section>
    );
  }

  if (detailsQuery.isLoading || sessionQuery.isLoading) {
    return <LoadingState label={t("loading")} rows={4} />;
  }

  if (detailsQuery.isError || !detailsQuery.data) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold tracking-tight">{t("errorTitle")}</h1>
        <FormAlert message={invitationError(detailsQuery.error, t)} />
      </section>
    );
  }

  const details = detailsQuery.data;
  const session = sessionQuery.data ?? null;
  const nextPath = `/invitations/accept?token=${encodeURIComponent(token)}`;
  const signInHref = `/login?next=${encodeURIComponent(nextPath)}`;

  if (accepted) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold tracking-tight">{t("successTitle")}</h1>
        <p className="text-sm text-muted-foreground">
          {createdAccount
            ? t("newAccountSuccess", { organization: details.organizationName })
            : t("successDescription", { organization: details.organizationName })}
        </p>
        <Button asChild className="w-full">
          <Link href={createdAccount ? signInHref : "/team"}>
            {createdAccount ? t("goToLogin") : t("openTeam")}
          </Link>
        </Button>
      </section>
    );
  }

  if (session && session.user.email !== details.email) {
    return (
      <section className="space-y-4 rounded-lg border border-border bg-card p-6 shadow-soft">
        <h1 className="text-2xl font-semibold tracking-tight">{t("mismatchTitle")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("mismatchDescription", { email: details.email })}
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link href={signInHref}>{t("signIn")}</Link>
        </Button>
      </section>
    );
  }

  const needsAccount = !session && !details.hasAccount;

  async function handleAccept(): Promise<void> {
    if (submitting) {
      return;
    }

    if (needsAccount) {
      if (name.trim().length === 0) {
        setFormError(t("errors.VALIDATION_ERROR"));

        return;
      }

      if (password.length < 12) {
        setFormError(t("errors.VALIDATION_ERROR"));

        return;
      }

      if (password !== confirmPassword) {
        setFormError(t("mismatch"));

        return;
      }
    }

    setSubmitting(true);
    setFormError(null);

    try {
      await acceptInvitation(
        token ?? "",
        needsAccount ? { name: name.trim(), password } : {},
        getAccessToken(),
      );
      setCreatedAccount(needsAccount);
      setAccepted(true);
    } catch (cause) {
      setFormError(invitationError(cause, t));
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-6 shadow-soft">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("subtitle", {
            organization: details.organizationName,
            role: t(`roles.${details.role}`),
          })}
        </p>
      </header>

      <dl className="grid gap-2 rounded-md bg-muted/40 p-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t("emailLabel")}</dt>
          <dd className="truncate font-medium">{details.email}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t("expires")}</dt>
          <dd className="font-medium">
            {format.dateTime(new Date(details.expiresAt), { dateStyle: "medium" })}
          </dd>
        </div>
      </dl>

      {formError ? <FormAlert message={formError} /> : null}

      {needsAccount ? (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void handleAccept();
          }}
        >
          <div className="space-y-2">
            <label htmlFor="invitation-name" className="text-sm font-medium">
              {t("name")}
            </label>
            <Input
              id="invitation-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              required
            />
          </div>

          <PasswordField
            label={t("password")}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <PasswordField
            id="invitation-confirm-password"
            label={t("confirmPassword")}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t("creating") : t("createAccept")}
          </Button>
        </form>
      ) : session ? (
        <Button
          type="button"
          className="w-full"
          onClick={() => void handleAccept()}
          disabled={submitting}
        >
          {submitting ? t("accepting") : t("accept")}
        </Button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("signInDescription", { email: details.email })}
          </p>
          <Button asChild className="w-full">
            <Link href={signInHref}>{t("signIn")}</Link>
          </Button>
        </div>
      )}
    </section>
  );
}

export { AcceptInvitation };
