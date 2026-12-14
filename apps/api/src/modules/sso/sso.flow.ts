import { createHmac, timingSafeEqual } from "node:crypto";

import type { SsoProviderValue } from "../../lib/contracts/sso.js";

export const SSO_FLOW_COOKIE = "kad_sso_flow";
export const SSO_FLOW_TTL_MS = 10 * 60 * 1000;

export interface SsoFlow {
  organizationSlug: string;
  provider: SsoProviderValue;
  state: string;
  nonce: string;
  verifier: string;
  redirectUri: string;
  issuedAt: number;
}

function signature(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function encodeFlow(flow: SsoFlow, secret: string): string {
  const payload = Buffer.from(JSON.stringify(flow), "utf8").toString("base64url");

  return `${payload}.${signature(payload, secret)}`;
}

export function decodeFlow(value: unknown, secret: string, now = Date.now()): SsoFlow | null {
  if (typeof value !== "string" || value.length === 0) {
    return null;
  }

  const [payload, provided] = value.split(".");

  if (!payload || !provided) {
    return null;
  }

  const expected = signature(payload, secret);

  if (
    provided.length !== expected.length ||
    !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
  ) {
    return null;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }

  const record = parsed as Record<string, unknown>;

  if (
    typeof record["organizationSlug"] !== "string" ||
    typeof record["state"] !== "string" ||
    typeof record["nonce"] !== "string" ||
    typeof record["verifier"] !== "string" ||
    typeof record["redirectUri"] !== "string" ||
    typeof record["issuedAt"] !== "number" ||
    (record["provider"] !== "oidc" && record["provider"] !== "saml")
  ) {
    return null;
  }

  if (now - record["issuedAt"] > SSO_FLOW_TTL_MS) {
    return null;
  }

  return {
    organizationSlug: record["organizationSlug"],
    provider: record["provider"],
    state: record["state"],
    nonce: record["nonce"],
    verifier: record["verifier"],
    redirectUri: record["redirectUri"],
    issuedAt: record["issuedAt"],
  };
}

export function stateMatches(provided: string, expected: string): boolean {
  if (provided.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}
