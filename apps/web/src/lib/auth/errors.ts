import { ApiError } from "@/lib/api/client";

const KNOWN_CODES = new Set([
  "VALIDATION_ERROR",
  "INVALID_CREDENTIALS",
  "EMAIL_NOT_VERIFIED",
  "EMAIL_DOMAIN_NOT_ALLOWED",
  "EMAIL_ALREADY_REGISTERED",
  "EMAIL_DELIVERY_FAILED",
  "INVALID_VERIFICATION_TOKEN",
  "INVALID_RESET_TOKEN",
  "PASSWORD_NOT_SET",
  "INVALID_CURRENT_PASSWORD",
  "RATE_LIMITED",
  "INVALID_CSRF_TOKEN",
  "UNAUTHENTICATED",
  "OAUTH_NOT_CONFIGURED",
  "INVALID_OAUTH_STATE",
  "SSO_NOT_CONFIGURED",
  "SSO_ENFORCEMENT_ACTIVE",
  "SSO_BREAK_GLASS_2FA_REQUIRED",
  "SSO_LOGIN_FAILED",
  "SSO_STATE_INVALID",
  "SSO_EMAIL_NOT_VERIFIED",
  "SSO_DOMAIN_NOT_ALLOWED",
  "SSO_ACCOUNT_DISABLED",
  "SSO_MEMBERSHIP_SUSPENDED",
]);

export function isKnownAuthErrorCode(code: string | null | undefined): code is string {
  return typeof code === "string" && KNOWN_CODES.has(code);
}

export function authErrorMessage(error: unknown, t: (key: string) => string): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return t("errors.network");
    }

    const code = error.problem.code;

    if (code && KNOWN_CODES.has(code)) {
      return t(`errors.${code}`);
    }

    if (error.problem.errors?.[0]?.message) {
      return error.problem.errors[0].message;
    }

    return error.problem.detail.length > 0 ? error.problem.detail : t("errors.generic");
  }

  return t("errors.generic");
}
