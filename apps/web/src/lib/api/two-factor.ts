import { apiRequest, ApiError } from "@/lib/api/client";

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
}

export interface TwoFactorEnrollment {
  secret: string;
  otpauthUri: string;
  qrDataUrl: string | null;
}

interface TwoFactorChallengeResponse {
  twoFactorRequired: true;
  challengeToken: string;
  expiresAt: string;
}

export class TwoFactorRequiredError extends Error {
  readonly challengeToken: string;
  readonly expiresAt: string;

  constructor(response: TwoFactorChallengeResponse) {
    super("A two-factor code is required.");
    this.name = "TwoFactorRequiredError";
    this.challengeToken = response.challengeToken;
    this.expiresAt = response.expiresAt;
  }
}

export function isTwoFactorRequired(error: unknown): error is TwoFactorRequiredError {
  return error instanceof TwoFactorRequiredError;
}

export function assertTwoFactorAllowed(response: unknown): void {
  if (
    typeof response === "object" &&
    response !== null &&
    (response as { twoFactorRequired?: unknown }).twoFactorRequired === true
  ) {
    throw new TwoFactorRequiredError(response as TwoFactorChallengeResponse);
  }
}

export function twoFactorErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message.length > 0 ? error.message : fallback;
  }

  return fallback;
}

export function readTwoFactorChallenge(response: unknown): TwoFactorChallengeResponse | null {
  if (
    typeof response === "object" &&
    response !== null &&
    (response as { twoFactorRequired?: unknown }).twoFactorRequired === true
  ) {
    return response as TwoFactorChallengeResponse;
  }

  return null;
}

export async function requestTwoFactorEnrollment(
  accessToken: string,
): Promise<TwoFactorEnrollment> {
  const response = await apiRequest<{ enrollment: TwoFactorEnrollment }>(
    "/api/v1/auth/2fa/enroll",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  return response.enrollment;
}

export async function verifyTwoFactorEnrollment(
  accessToken: string,
  code: string,
): Promise<string[]> {
  const response = await apiRequest<{ status: "enabled"; recoveryCodes: string[] }>(
    "/api/v1/auth/2fa/verify",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { code },
    },
  );

  return response.recoveryCodes;
}

export async function fetchTwoFactorStatus(accessToken: string): Promise<TwoFactorStatus> {
  const response = await apiRequest<{ status: TwoFactorStatus }>("/api/v1/auth/2fa/status", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return response.status;
}

export async function disableTwoFactor(
  accessToken: string,
  input: { password?: string; code?: string },
): Promise<void> {
  await apiRequest("/api/v1/auth/2fa/disable", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
    body: input,
  });
}

export async function regenerateRecoveryCodes(
  accessToken: string,
  code: string,
): Promise<string[]> {
  const response = await apiRequest<{ recoveryCodes: string[] }>(
    "/api/v1/auth/2fa/recovery-codes/regenerate",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { code },
    },
  );

  return response.recoveryCodes;
}
