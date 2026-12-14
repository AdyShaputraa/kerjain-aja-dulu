import { createRemoteJWKSet, jwtVerify } from "jose";

import { assertSafeRemoteUrl } from "./sso.url.js";

import type { SsoTestCheck } from "../../lib/contracts/sso.js";

export class SsoConnectionError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SsoConnectionError";
    this.code = code;
  }
}

export interface OidcDiscovery {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
}

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
}

export interface OidcExchangeInput {
  discovery: OidcDiscovery;
  code: string;
  codeVerifier: string;
  redirectUri: string;
  nonce: string;
}

export interface OidcTokenVerifierInput {
  idToken: string;
  issuer: string;
  audience: string;
  jwksUri: string;
  nonce: string;
  now: Date;
}

export type OidcTokenVerifier = (input: OidcTokenVerifierInput) => Promise<Record<string, unknown>>;

export interface OidcClient {
  discover(issuer: string): Promise<OidcDiscovery>;
  test(config: OidcConfig): Promise<SsoTestCheck[]>;
  exchange(config: OidcConfig, input: OidcExchangeInput): Promise<Record<string, unknown>>;
}

export interface OidcClientOptions {
  fetchImpl?: typeof fetch;
  verifyIdToken?: OidcTokenVerifier;
  timeoutMs?: number;
  discoveryTtlMs?: number;
  now?: () => Date;
}

const DISCOVERY_TTL_MS = 10 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readEndpoint(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new SsoConnectionError(
      "OIDC_DISCOVERY_INVALID",
      `The discovery document is missing ${field}.`,
    );
  }

  let url: URL;

  try {
    url = assertSafeRemoteUrl(value, { allowHttp: process.env["NODE_ENV"] !== "production" });
  } catch {
    throw new SsoConnectionError(
      "OIDC_DISCOVERY_INVALID",
      `The discovery document has an invalid ${field}.`,
    );
  }

  return url.toString();
}

export function discoveryUrl(issuer: string): string {
  return `${issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`;
}

export const defaultOidcTokenVerifier: OidcTokenVerifier = async (input) => {
  const jwks = createRemoteJWKSet(new URL(input.jwksUri), { timeoutDuration: 5_000 });
  const { payload } = await jwtVerify(input.idToken, jwks, {
    issuer: input.issuer,
    audience: input.audience,
    clockTolerance: 60,
    algorithms: [
      "RS256",
      "RS384",
      "RS512",
      "ES256",
      "ES384",
      "ES512",
      "PS256",
      "PS384",
      "PS512",
      "EdDSA",
    ],
    currentDate: input.now,
  });

  if (payload["nonce"] !== input.nonce) {
    throw new SsoConnectionError("OIDC_NONCE_INVALID", "The identity token nonce does not match.");
  }

  return payload as Record<string, unknown>;
};

export function createOidcClient(options: OidcClientOptions = {}): OidcClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const verifyIdToken = options.verifyIdToken ?? defaultOidcTokenVerifier;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const discoveryTtlMs = options.discoveryTtlMs ?? DISCOVERY_TTL_MS;
  const now = options.now ?? (() => new Date());
  const cache = new Map<string, { value: OidcDiscovery; expiresAt: number }>();

  async function request(url: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;

    try {
      response = await fetchImpl(url, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new SsoConnectionError(
        "OIDC_UNREACHABLE",
        "The identity provider could not be reached.",
      );
    }

    if (!response.ok) {
      throw new SsoConnectionError(
        "OIDC_UNREACHABLE",
        "The identity provider returned an unexpected response.",
      );
    }

    return response;
  }

  async function discover(issuer: string): Promise<OidcDiscovery> {
    const normalized = issuer.replace(/\/+$/, "");

    try {
      assertSafeRemoteUrl(normalized, { allowHttp: process.env["NODE_ENV"] !== "production" });
    } catch (error) {
      throw new SsoConnectionError(
        "OIDC_ISSUER_INVALID",
        error instanceof Error ? error.message : "The issuer URL is invalid.",
      );
    }

    const cached = cache.get(normalized);

    if (cached && cached.expiresAt > now().getTime()) {
      return cached.value;
    }

    const response = await request(discoveryUrl(normalized));
    let document: unknown;

    try {
      document = await response.json();
    } catch {
      throw new SsoConnectionError(
        "OIDC_DISCOVERY_INVALID",
        "The discovery document is not valid JSON.",
      );
    }

    if (!isRecord(document)) {
      throw new SsoConnectionError("OIDC_DISCOVERY_INVALID", "The discovery document is invalid.");
    }

    const discoveredIssuer = readEndpoint(document["issuer"], "issuer");

    if (discoveredIssuer.replace(/\/+$/, "") !== normalized) {
      throw new SsoConnectionError(
        "OIDC_ISSUER_MISMATCH",
        "The discovery document issuer does not match the configured issuer.",
      );
    }

    const discovery: OidcDiscovery = {
      issuer: discoveredIssuer,
      authorizationEndpoint: readEndpoint(
        document["authorization_endpoint"],
        "authorization_endpoint",
      ),
      tokenEndpoint: readEndpoint(document["token_endpoint"], "token_endpoint"),
      jwksUri: readEndpoint(document["jwks_uri"], "jwks_uri"),
    };

    cache.set(normalized, { value: discovery, expiresAt: now().getTime() + discoveryTtlMs });

    return discovery;
  }

  return {
    discover,

    async test(config) {
      const discovery = await discover(config.issuer);
      const checks: SsoTestCheck[] = [
        { name: "discovery", ok: true },
        { name: "issuer", ok: true },
        {
          name: "endpoints",
          ok: Boolean(
            discovery.authorizationEndpoint && discovery.tokenEndpoint && discovery.jwksUri,
          ),
        },
      ];
      const response = await request(discovery.jwksUri);
      let jwks: unknown;

      try {
        jwks = await response.json();
      } catch {
        throw new SsoConnectionError("OIDC_JWKS_INVALID", "The JWKS document is not valid JSON.");
      }

      if (!isRecord(jwks) || !Array.isArray(jwks["keys"]) || jwks["keys"].length === 0) {
        throw new SsoConnectionError("OIDC_JWKS_INVALID", "The JWKS document has no signing keys.");
      }

      checks.push({ name: "jwks", ok: true });

      return checks;
    },

    async exchange(config, input) {
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code: input.code,
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
        client_id: config.clientId,
      });
      const response = await request(input.discovery.tokenEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`,
        },
        body: body.toString(),
      });
      let tokens: unknown;

      try {
        tokens = await response.json();
      } catch {
        throw new SsoConnectionError(
          "OIDC_TOKEN_INVALID",
          "The token endpoint returned invalid JSON.",
        );
      }

      if (!isRecord(tokens) || typeof tokens["id_token"] !== "string") {
        throw new SsoConnectionError(
          "OIDC_TOKEN_INVALID",
          "The token response is missing an id_token.",
        );
      }

      try {
        return await verifyIdToken({
          idToken: tokens["id_token"],
          issuer: input.discovery.issuer,
          audience: config.clientId,
          jwksUri: input.discovery.jwksUri,
          nonce: input.nonce,
          now: now(),
        });
      } catch (error) {
        if (error instanceof SsoConnectionError) {
          throw error;
        }

        throw new SsoConnectionError("OIDC_TOKEN_INVALID", "The id_token could not be verified.");
      }
    },
  };
}
