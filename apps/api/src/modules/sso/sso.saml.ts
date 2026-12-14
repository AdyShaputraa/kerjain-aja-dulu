import { X509Certificate } from "node:crypto";

import { InMemoryCacheProvider, SAML, ValidateInResponseTo } from "@node-saml/node-saml";
import { DOMParser } from "@xmldom/xmldom";

import { SsoConnectionError } from "./sso.oidc.js";
import { assertSafeRemoteUrl } from "./sso.url.js";

import type { SsoTestCheck } from "../../lib/contracts/sso.js";
import type { CacheProvider } from "@node-saml/node-saml";

const SAML_REDIRECT_BINDING = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect";
const SAML_POST_BINDING = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST";

export interface SamlMetadata {
  entityId: string | null;
  ssoUrl: string;
  certificates: string[];
}

export interface SamlClientConfig {
  organizationSlug: string;
  /** SP entity ID, also the public metadata URL. */
  issuer: string;
  callbackUrl: string;
  ssoUrl: string;
  idpIssuer?: string | null;
  certificates: string[];
}

export interface SamlLoginProfile {
  email: string | null;
  name: string | null;
  nameId: string | null;
  sessionIndex: string | null;
  assertionId: string | null;
  claims: Record<string, unknown>;
}

export interface SamlClient {
  createLoginUrl(relayState: string): Promise<string>;
  validateResponse(body: Record<string, string>): Promise<SamlLoginProfile>;
  metadata(): string;
}

export interface SamlClientOptions {
  cacheProvider?: CacheProvider;
}

const cacheProviders = new Map<string, CacheProvider>();

function cacheProviderFor(organizationSlug: string, override?: CacheProvider): CacheProvider {
  if (override) {
    return override;
  }

  const existing = cacheProviders.get(organizationSlug);

  if (existing) {
    return existing;
  }

  const created = new InMemoryCacheProvider({ keyExpirationPeriodMs: 10 * 60 * 1000 });

  cacheProviders.set(organizationSlug, created);

  return created;
}

export function toPemCertificates(value: string): string[] {
  const blocks = value.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);

  if (blocks && blocks.length > 0) {
    return blocks.map((block) => `${block.trim()}\n`);
  }

  const compact = value.replace(/\s+/g, "");

  if (compact.length === 0 || !/^[A-Za-z0-9+/=]+$/.test(compact)) {
    throw new SsoConnectionError(
      "SAML_CERTIFICATE_INVALID",
      "The certificate must be a PEM or base64 X.509 certificate.",
    );
  }

  const lines = compact.match(/.{1,64}/g) ?? [];

  return [`-----BEGIN CERTIFICATE-----\n${lines.join("\n")}\n-----END CERTIFICATE-----\n`];
}

export function validateCertificates(value: string): string[] {
  const certificates = toPemCertificates(value);

  for (const certificate of certificates) {
    try {
      // Constructing the certificate validates the DER payload and structure.
      new X509Certificate(certificate);
    } catch {
      throw new SsoConnectionError(
        "SAML_CERTIFICATE_INVALID",
        "The certificate could not be parsed.",
      );
    }
  }

  return certificates;
}

function textContent(node: { textContent?: string | null } | null): string | null {
  if (!node) {
    return null;
  }

  const value = node.textContent?.trim() ?? "";

  return value.length > 0 ? value : null;
}

export function parseSamlMetadata(xml: string): SamlMetadata {
  let document;

  try {
    document = new DOMParser({
      onError: () => {
        throw new Error("Invalid XML.");
      },
    }).parseFromString(xml, "text/xml");
  } catch {
    throw new SsoConnectionError(
      "SAML_METADATA_INVALID",
      "The metadata document is not valid XML.",
    );
  }

  if (!document || !document.documentElement) {
    throw new SsoConnectionError(
      "SAML_METADATA_INVALID",
      "The metadata document is not valid XML.",
    );
  }

  const descriptors = document.getElementsByTagNameNS("*", "EntityDescriptor");
  const descriptor = descriptors.item(0);
  const entityId = descriptor?.getAttribute("entityID") ?? null;
  const services = document.getElementsByTagNameNS("*", "SingleSignOnService");
  let ssoUrl: string | null = null;

  for (const binding of [SAML_REDIRECT_BINDING, SAML_POST_BINDING]) {
    for (let index = 0; index < services.length; index += 1) {
      const service = services.item(index);

      if (service?.getAttribute("Binding") === binding) {
        ssoUrl = service.getAttribute("Location");
        break;
      }
    }

    if (ssoUrl) {
      break;
    }
  }

  if (!ssoUrl) {
    throw new SsoConnectionError(
      "SAML_METADATA_INVALID",
      "The metadata document has no SingleSignOnService endpoint.",
    );
  }

  const keyDescriptors = document.getElementsByTagNameNS("*", "KeyDescriptor");
  const signing: string[] = [];
  const all: string[] = [];

  for (let index = 0; index < keyDescriptors.length; index += 1) {
    const keyDescriptor = keyDescriptors.item(index);
    const certificates = keyDescriptor
      ? keyDescriptor.getElementsByTagNameNS("*", "X509Certificate")
      : null;

    if (!certificates) {
      continue;
    }

    for (let certIndex = 0; certIndex < certificates.length; certIndex += 1) {
      const value = textContent(certificates.item(certIndex));

      if (!value) {
        continue;
      }

      all.push(value);

      if (!keyDescriptor?.getAttribute("use") || keyDescriptor.getAttribute("use") === "signing") {
        signing.push(value);
      }
    }
  }

  const certificates = (signing.length > 0 ? signing : all).map(
    (certificate) => toPemCertificates(certificate)[0] as string,
  );

  if (certificates.length === 0) {
    throw new SsoConnectionError(
      "SAML_METADATA_INVALID",
      "The metadata document has no signing certificate.",
    );
  }

  return { entityId, ssoUrl, certificates };
}

export interface SamlMetadataResolverOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  ttlMs?: number;
  now?: () => Date;
}

export interface SamlMetadataResolver {
  resolve(metadataUrl: string): Promise<SamlMetadata>;
}

export function createSamlMetadataResolver(
  options: SamlMetadataResolverOptions = {},
): SamlMetadataResolver {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const ttlMs = options.ttlMs ?? 10 * 60 * 1000;
  const now = options.now ?? (() => new Date());
  const cache = new Map<string, { value: SamlMetadata; expiresAt: number }>();

  return {
    async resolve(metadataUrl) {
      assertSafeRemoteUrl(metadataUrl, { allowHttp: process.env["NODE_ENV"] !== "production" });

      const cached = cache.get(metadataUrl);

      if (cached && cached.expiresAt > now().getTime()) {
        return cached.value;
      }

      let response: Response;

      try {
        response = await fetchImpl(metadataUrl, {
          headers: { Accept: "application/xml, text/xml;q=0.9, */*;q=0.8" },
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new SsoConnectionError(
          "SAML_METADATA_UNREACHABLE",
          "The metadata URL could not be reached.",
        );
      }

      if (!response.ok) {
        throw new SsoConnectionError(
          "SAML_METADATA_UNREACHABLE",
          "The metadata URL returned an unexpected response.",
        );
      }

      const xml = await response.text();

      if (xml.length > 1_000_000) {
        throw new SsoConnectionError(
          "SAML_METADATA_INVALID",
          "The metadata document is too large.",
        );
      }

      const metadata = parseSamlMetadata(xml);

      cache.set(metadataUrl, { value: metadata, expiresAt: now().getTime() + ttlMs });

      return metadata;
    },
  };
}

export function createSamlClient(
  config: SamlClientConfig,
  options: SamlClientOptions = {},
): SamlClient {
  const certificates = config.certificates;

  if (certificates.length === 0) {
    throw new SsoConnectionError("SAML_CERTIFICATE_INVALID", "A signing certificate is required.");
  }

  const saml = new SAML({
    callbackUrl: config.callbackUrl,
    issuer: config.issuer,
    audience: config.issuer,
    entryPoint: config.ssoUrl,
    idpCert: certificates.length === 1 ? (certificates[0] as string) : certificates,
    ...(config.idpIssuer ? { idpIssuer: config.idpIssuer } : {}),
    identifierFormat: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
    validateInResponseTo: ValidateInResponseTo.always,
    rejectReplayedAssertions: true,
    wantAssertionsSigned: true,
    wantAuthnResponseSigned: false,
    acceptedClockSkewMs: 60_000,
    requestIdExpirationPeriodMs: 10 * 60 * 1000,
    cacheProvider: cacheProviderFor(config.organizationSlug, options.cacheProvider),
  });

  return {
    createLoginUrl(relayState) {
      return saml.getAuthorizeUrlAsync(relayState, {});
    },

    async validateResponse(body) {
      const response = body["SAMLResponse"];

      if (typeof response !== "string" || response.length === 0) {
        throw new SsoConnectionError("SAML_RESPONSE_INVALID", "The SAML response is missing.");
      }

      let result;

      try {
        result = await saml.validatePostResponseAsync({ SAMLResponse: response });
      } catch {
        throw new SsoConnectionError(
          "SAML_RESPONSE_INVALID",
          "The SAML response could not be verified.",
        );
      }

      const profile = result.profile;

      if (!profile) {
        throw new SsoConnectionError("SAML_RESPONSE_INVALID", "The SAML response has no profile.");
      }

      const nameId = typeof profile.nameID === "string" ? profile.nameID : null;
      const assertion = profile.getAssertion?.() as Record<string, unknown> | undefined;
      const assertionId =
        typeof assertion?.["@ID"] === "string"
          ? (assertion["@ID"] as string)
          : typeof assertion?.["ID"] === "string"
            ? (assertion["ID"] as string)
            : null;
      const claims = { ...(profile as Record<string, unknown>) };
      const email =
        typeof claims["email"] === "string"
          ? claims["email"]
          : typeof claims["mail"] === "string"
            ? claims["mail"]
            : null;

      return {
        email,
        name:
          typeof claims["displayName"] === "string"
            ? claims["displayName"]
            : typeof claims["name"] === "string"
              ? claims["name"]
              : null,
        nameId,
        sessionIndex: typeof profile.sessionIndex === "string" ? profile.sessionIndex : null,
        assertionId,
        claims,
      };
    },

    metadata() {
      return saml.generateServiceProviderMetadata(null);
    },
  };
}

export interface SamlServerConfig {
  issuer: string;
  callbackUrl: string;
  ssoUrl: string;
  idpIssuer?: string | null;
  certificate: string;
}

export async function testSamlConnection(
  config: SamlServerConfig,
  metadata: SamlMetadata | null,
): Promise<SsoTestCheck[]> {
  const certificates = validateCertificates(
    metadata ? metadata.certificates.join("\n") : config.certificate,
  );
  const ssoUrl = metadata?.ssoUrl ?? config.ssoUrl;

  assertSafeRemoteUrl(ssoUrl, { allowHttp: process.env["NODE_ENV"] !== "production" });

  const idpIssuer = config.idpIssuer ?? metadata?.entityId ?? null;

  // Constructing the client validates every option that node-saml requires.
  createSamlClient({
    organizationSlug: "connection-test",
    issuer: config.issuer,
    callbackUrl: config.callbackUrl,
    ssoUrl,
    ...(idpIssuer ? { idpIssuer } : {}),
    certificates,
  });

  return [
    { name: "metadata", ok: metadata !== null },
    { name: "certificate", ok: true },
    { name: "entryPoint", ok: true },
  ];
}
