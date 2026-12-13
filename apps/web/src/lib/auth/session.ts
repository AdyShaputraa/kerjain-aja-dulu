import { env } from "@/env";
import { apiRequest, ApiError } from "@/lib/api/client";
import { TwoFactorRequiredError } from "@/lib/api/two-factor";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  locale: string;
  timezone: string;
}

export interface AuthMembership {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: "owner" | "admin" | "member" | "viewer";
  status: "active";
}

export interface Session {
  user: AuthUser & { emailVerifiedAt: string | null };
  memberships: AuthMembership[];
}

interface AuthenticatedLoginResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  csrfToken: string;
  user: AuthUser;
}

interface TwoFactorChallengeResponse {
  twoFactorRequired: true;
  challengeToken: string;
  expiresAt: string;
}

type LoginResponse = AuthenticatedLoginResponse | TwoFactorChallengeResponse;

interface RefreshResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  csrfToken: string;
}

let accessToken: string | null = null;
let csrfToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const prefix = `${name}=`;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return match ? decodeURIComponent(match.slice(prefix.length)) : null;
}

export function getCsrfToken(): string {
  return csrfToken ?? readCookie("kad_csrf") ?? "";
}

function setSessionTokens(response: { accessToken: string; csrfToken: string }): void {
  accessToken = response.accessToken;
  csrfToken = response.csrfToken;
}

export function clearSessionTokens(): void {
  accessToken = null;
  csrfToken = null;
}

export function getAccessToken(): string | null {
  return accessToken;
}

async function requestMe(): Promise<Session> {
  if (!accessToken) {
    throw new ApiError({
      type: "about:blank",
      title: "Unauthorized",
      status: 401,
      detail: "No access token is available.",
      instance: "/api/v1/auth/me",
      requestId: "client",
    });
  }

  return apiRequest<Session>("/api/v1/auth/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

async function refreshOnce(): Promise<boolean> {
  try {
    const response = await apiRequest<RefreshResponse>("/api/v1/auth/refresh", {
      method: "POST",
      headers: { "X-CSRF-Token": getCsrfToken() },
    });

    setSessionTokens(response);

    return true;
  } catch {
    clearSessionTokens();

    return false;
  }
}

export function refreshSession(): Promise<boolean> {
  refreshPromise ??= refreshOnce().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function getSession(): Promise<Session | null> {
  if (!accessToken && !(await refreshSession())) {
    return null;
  }

  try {
    return await requestMe();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearSessionTokens();

      if (!(await refreshSession())) {
        return null;
      }

      return requestMe();
    }

    throw error;
  }
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const response = await apiRequest<LoginResponse>("/api/v1/auth/login", {
    method: "POST",
    body: { email, password },
  });

  if ("twoFactorRequired" in response) {
    throw new TwoFactorRequiredError(response);
  }

  setSessionTokens(response);

  return response.user;
}

export async function completeTwoFactorLogin(
  challengeToken: string,
  input: { code?: string; recoveryCode?: string },
): Promise<AuthUser> {
  const response = await apiRequest<AuthenticatedLoginResponse>("/api/v1/auth/2fa/challenge", {
    method: "POST",
    body: { challengeToken, ...input },
  });

  setSessionTokens(response);

  return response.user;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest("/api/v1/auth/logout", {
      method: "POST",
      headers: { "X-CSRF-Token": getCsrfToken() },
    });
  } finally {
    clearSessionTokens();
  }
}

export async function register(input: {
  email: string;
  password: string;
  name?: string;
}): Promise<void> {
  await apiRequest("/api/v1/auth/register", {
    method: "POST",
    body: input,
  });
}

export async function resendVerification(email: string): Promise<void> {
  await apiRequest("/api/v1/auth/resend-verification", {
    method: "POST",
    body: { email },
  });
}

export async function verifyEmail(token: string): Promise<void> {
  await apiRequest("/api/v1/auth/verify-email", {
    method: "POST",
    body: { token },
  });
}

export async function forgotPassword(email: string): Promise<void> {
  await apiRequest("/api/v1/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await apiRequest("/api/v1/auth/reset-password", {
    method: "POST",
    body: { token, password },
  });
}

export function oauthUrl(provider: "google" | "github"): string {
  return `${env.NEXT_PUBLIC_API_URL}/api/v1/auth/oauth/${provider}`;
}
