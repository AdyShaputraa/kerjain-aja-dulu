import { createHash, randomBytes } from "node:crypto";

import { AppError } from "../../lib/app-error.js";
import {
  type SsoAttributeMapping,
  type SsoPublicStatus,
  type SsoRoleMapping,
} from "../../lib/contracts/sso.js";
import { createOpaqueToken } from "../../lib/tokens.js";

import { decodeFlow, encodeFlow, stateMatches, type SsoFlow } from "./sso.flow.js";
import { SsoConnectionError, type OidcClient, type OidcDiscovery } from "./sso.oidc.js";
import {
  emailDomain,
  identityFromClaims,
  mapRole,
  normalizeEmail,
  normalizeAttributeMapping,
  normalizeRoleMapping,
  type SsoExternalIdentity,
} from "./sso.provisioning.js";
import { createSamlClient, validateCertificates, type SamlMetadataResolver } from "./sso.saml.js";
import { ssoUrls } from "./sso.service.js";

import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { SecretBox } from "../../lib/secret-box.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type {
  SsoConfigRecord,
  SsoOrganizationRecord,
  SsoServiceRepository,
} from "./sso.repository.js";
import type { MembershipRole, SsoProvider } from "@prisma/client";
import type { Logger } from "pino";

export interface SsoSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: {
    id: string;
    email: string;
    name: string | null;
    locale: string;
    timezone: string;
  };
}

export interface SsoSessionIssuer {
  issueSessionForUser(userId: string): Promise<SsoSession>;
}

export interface SsoLoginServiceDeps {
  repository: SsoServiceRepository;
  secretBox: SecretBox;
  oidc: OidcClient;
  samlMetadata: SamlMetadataResolver;
  sessions: SsoSessionIssuer;
  apiPublicUrl: string;
  webUrl: string;
  flowSecret: string;
  events?: DomainEventPublisher;
  audit?: AuditWriter;
  logger?: Pick<Logger, "info" | "warn">;
  now?: () => Date;
}

export interface SsoStartResult {
  redirectUrl: string;
  flow: string;
}

export interface SsoCompleteResult {
  session: SsoSession;
  redirectUrl: string;
}

export interface SsoLoginService {
  publicStatus(organizationSlug: string): Promise<SsoPublicStatus>;
  startOidc(organizationSlug: string): Promise<SsoStartResult>;
  completeOidc(input: {
    organizationSlug: string;
    code: string;
    state: string;
    flowCookie: unknown;
  }): Promise<SsoCompleteResult>;
  startSaml(organizationSlug: string): Promise<SsoStartResult>;
  completeSaml(input: {
    organizationSlug: string;
    relayState: string;
    flowCookie: unknown;
    body: Record<string, string>;
  }): Promise<SsoCompleteResult>;
  samlMetadata(organizationSlug: string): Promise<string>;
}

interface RuntimeConfig {
  organization: SsoOrganizationRecord;
  config: SsoConfigRecord;
  attributeMapping: SsoAttributeMapping;
  roleMapping: SsoRoleMapping;
}

interface SamlRuntime extends RuntimeConfig {
  ssoUrl: string;
  certificates: string[];
  idpIssuer: string | null;
}

const notConfigured = (): AppError =>
  new AppError(404, "Not Found", "SSO is not enabled for this organization.", {
    code: "SSO_NOT_CONFIGURED",
  });

const loginFailed = (): AppError =>
  new AppError(401, "Unauthorized", "SSO login could not be completed.", {
    code: "SSO_LOGIN_FAILED",
  });

const invalidFlow = (): AppError =>
  new AppError(400, "Bad Request", "The SSO login state is invalid or has expired.", {
    code: "SSO_STATE_INVALID",
  });

function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  return { verifier, challenge };
}

function sessionRedirect(webUrl: string): string {
  return `${webUrl.replace(/\/+$/, "")}/auth/callback?status=ok`;
}

function connectionFailure(error: unknown): never {
  if (error instanceof SsoConnectionError) {
    throw new AppError(502, "Bad Gateway", error.message, { code: error.code });
  }

  throw error;
}

export function createSsoLoginService(deps: SsoLoginServiceDeps): SsoLoginService {
  const now = deps.now ?? (() => new Date());
  const webUrl = deps.webUrl.replace(/\/+$/, "");

  async function loadRuntime(
    organizationSlug: string,
    provider: SsoProvider,
    options: { requireEnabled?: boolean; requireProvider?: boolean } = {},
  ): Promise<RuntimeConfig> {
    const organization = await deps.repository.findOrganizationBySlug(organizationSlug);

    if (!organization) {
      throw notConfigured();
    }

    const config = await deps.repository.findByOrganizationId(organization.id);

    if (
      !config ||
      (options.requireEnabled !== false && !config.enabled) ||
      (options.requireProvider !== false && config.provider !== provider)
    ) {
      throw notConfigured();
    }

    return {
      organization,
      config,
      attributeMapping: normalizeAttributeMapping(config.attributeMapping),
      roleMapping: normalizeRoleMapping(config.roleMapping),
    };
  }

  async function resolveSaml(runtime: RuntimeConfig): Promise<SamlRuntime> {
    const { config } = runtime;
    const needsMetadata = !(config.ssoUrl && config.certificate);

    if (needsMetadata && !config.metadataUrl) {
      throw new AppError(
        400,
        "Bad Request",
        "This SAML configuration is incomplete. Test it from settings first.",
        { code: "SSO_CONFIG_INCOMPLETE" },
      );
    }

    const metadata =
      needsMetadata && config.metadataUrl
        ? await deps.samlMetadata.resolve(config.metadataUrl)
        : null;
    const ssoUrl = config.ssoUrl ?? metadata?.ssoUrl ?? null;
    const certificate = config.certificate ?? metadata?.certificates.join("\n") ?? null;

    if (!ssoUrl || !certificate) {
      throw new AppError(
        400,
        "Bad Request",
        "This SAML configuration is incomplete. Test it from settings first.",
        { code: "SSO_CONFIG_INCOMPLETE" },
      );
    }

    let certificates: string[];

    try {
      certificates = validateCertificates(certificate);
    } catch (error) {
      if (error instanceof SsoConnectionError) {
        throw new AppError(400, "Bad Request", error.message, { code: error.code });
      }

      throw error;
    }

    return {
      ...runtime,
      ssoUrl,
      certificates,
      idpIssuer: config.issuer ?? metadata?.entityId ?? null,
    };
  }

  function samlClient(runtime: SamlRuntime) {
    const urls = ssoUrls(deps.apiPublicUrl, runtime.organization.slug);

    return createSamlClient({
      organizationSlug: runtime.organization.slug,
      issuer: urls.metadataUrl,
      callbackUrl: urls.acsUrl,
      ssoUrl: runtime.ssoUrl,
      idpIssuer: runtime.idpIssuer,
      certificates: runtime.certificates,
    });
  }

  async function provision(
    runtime: RuntimeConfig,
    identity: SsoExternalIdentity,
    provider: SsoProvider,
  ): Promise<{ userId: string; role: MembershipRole; provisioned: boolean }> {
    const email = normalizeEmail(identity.email);

    if (!email.includes("@")) {
      throw loginFailed();
    }

    if (!identity.emailVerified) {
      throw new AppError(
        401,
        "Unauthorized",
        "The identity provider did not return a verified email address.",
        { code: "SSO_EMAIL_NOT_VERIFIED" },
      );
    }

    const domains = runtime.organization.allowedEmailDomains;

    if (domains.length > 0 && !domains.includes(emailDomain(email))) {
      throw new AppError(
        403,
        "Forbidden",
        "This email domain is not allowed for the organization.",
        {
          code: "SSO_DOMAIN_NOT_ALLOWED",
        },
      );
    }

    const mappedRole = mapRole(
      runtime.roleMapping,
      identity.groups,
      runtime.organization.defaultRole,
    );
    const existing = await deps.repository.findUserByEmail(email);
    let userId: string;
    let role: MembershipRole = mappedRole;
    const provisioned = existing === null;

    if (existing?.deletedAt) {
      throw new AppError(403, "Forbidden", "This account is disabled.", {
        code: "SSO_ACCOUNT_DISABLED",
      });
    }

    if (!existing) {
      const created = await deps.repository.createProvisionedUser({
        email,
        name: identity.name,
        organizationId: runtime.organization.id,
        role: mappedRole,
        now: now(),
      });

      userId = created.userId;
    } else {
      userId = existing.id;

      if (existing.emailVerifiedAt === null) {
        await deps.repository.markEmailVerified(existing.id, now());
      }

      const membership = await deps.repository.findMembership(runtime.organization.id, existing.id);

      if (membership?.status === "suspended") {
        throw new AppError(403, "Forbidden", "This membership is suspended.", {
          code: "SSO_MEMBERSHIP_SUSPENDED",
        });
      }

      if (!membership) {
        await deps.repository.ensureMembership({
          userId,
          organizationId: runtime.organization.id,
          role: mappedRole,
        });
      } else {
        if (membership.status === "invited") {
          await deps.repository.activateMembership(membership.id);
        }

        if (membership.role === "owner") {
          // Never demote an owner automatically: losing the last owner locks the organization out.
          role = "owner";
        } else if (membership.role !== mappedRole) {
          await deps.repository.updateMembershipRole(membership.id, mappedRole);
        }
      }
    }

    if (provisioned) {
      deps.events?.publish({
        name: "auth.sso.user_provisioned",
        organizationId: runtime.organization.id,
        actorId: "system",
        occurredAt: now(),
        payload: { userId, provider, role },
      });
    }

    deps.events?.publish({
      name: "auth.sso.login",
      organizationId: runtime.organization.id,
      actorId: userId,
      occurredAt: now(),
      payload: { provider, role, provisioned },
    });

    loggerLog(deps.logger, "auth.sso.login", {
      organizationId: runtime.organization.id,
      userId,
      provider,
      role,
      provisioned,
    });

    await deps.audit?.record({
      organizationId: runtime.organization.id,
      actorId: userId,
      action: "sso.login",
      entityType: "user",
      entityId: userId,
      metadata: { provider, role, provisioned },
    });

    return { userId, role, provisioned };
  }

  async function finish(
    runtime: RuntimeConfig,
    identity: SsoExternalIdentity,
    provider: SsoProvider,
  ): Promise<SsoCompleteResult> {
    const result = await provision(runtime, identity, provider);
    const session = await deps.sessions.issueSessionForUser(result.userId);

    return { session, redirectUrl: sessionRedirect(webUrl) };
  }

  function oidcConfig(runtime: RuntimeConfig) {
    const { config } = runtime;

    if (!config.issuer || !config.clientId || !config.clientSecretEncrypted) {
      throw new AppError(400, "Bad Request", "This OIDC configuration is incomplete.", {
        code: "SSO_CONFIG_INCOMPLETE",
      });
    }

    let clientSecret: string;

    try {
      clientSecret = deps.secretBox.decrypt(config.clientSecretEncrypted);
    } catch {
      throw new AppError(
        500,
        "Internal Server Error",
        "The SSO configuration cannot be used right now.",
        { code: "SSO_SECRET_UNREADABLE" },
      );
    }

    return { issuer: config.issuer, clientId: config.clientId, clientSecret };
  }

  return {
    async publicStatus(organizationSlug) {
      const runtime = await loadRuntime(organizationSlug, "oidc", { requireProvider: false });

      return {
        organizationName: runtime.organization.name,
        provider: runtime.config.provider,
        enforced: runtime.config.enforced,
      };
    },

    async startOidc(organizationSlug) {
      const runtime = await loadRuntime(organizationSlug, "oidc");
      const config = oidcConfig(runtime);
      let discovery: OidcDiscovery;

      try {
        discovery = await deps.oidc.discover(config.issuer);
      } catch (error) {
        connectionFailure(error);
      }

      const pkce = pkcePair();
      const state = createOpaqueToken();
      const nonce = createOpaqueToken();
      const redirectUri = `${deps.apiPublicUrl.replace(/\/+$/, "")}/api/v1/auth/sso/oidc/${encodeURIComponent(organizationSlug)}/callback`;
      const url = new URL(discovery.authorizationEndpoint);

      url.searchParams.set("response_type", "code");
      url.searchParams.set("client_id", config.clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", state);
      url.searchParams.set("nonce", nonce);
      url.searchParams.set("code_challenge", pkce.challenge);
      url.searchParams.set("code_challenge_method", "S256");

      const flow: SsoFlow = {
        organizationSlug,
        provider: "oidc",
        state,
        nonce,
        verifier: pkce.verifier,
        redirectUri,
        issuedAt: now().getTime(),
      };

      return {
        redirectUrl: url.toString(),
        flow: encodeFlow(flow, deps.flowSecret),
      };
    },

    async completeOidc(input) {
      const flow = decodeFlow(input.flowCookie, deps.flowSecret, now().getTime());

      if (
        !flow ||
        flow.provider !== "oidc" ||
        flow.organizationSlug !== input.organizationSlug ||
        !stateMatches(input.state, flow.state)
      ) {
        throw invalidFlow();
      }

      const runtime = await loadRuntime(input.organizationSlug, "oidc");
      const config = oidcConfig(runtime);

      try {
        const discovery = await deps.oidc.discover(config.issuer);
        const claims = await deps.oidc.exchange(config, {
          discovery,
          code: input.code,
          codeVerifier: flow.verifier,
          redirectUri: flow.redirectUri,
          nonce: flow.nonce,
        });
        const identity = identityFromClaims(claims, runtime.attributeMapping, runtime.roleMapping);

        return await finish(runtime, identity, "oidc");
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }

        throw loginFailed();
      }
    },

    async startSaml(organizationSlug) {
      let runtime: SamlRuntime;

      try {
        runtime = await resolveSaml(await loadRuntime(organizationSlug, "saml"));
      } catch (error) {
        connectionFailure(error);
      }

      const flow: SsoFlow = {
        organizationSlug,
        provider: "saml",
        state: createOpaqueToken(),
        nonce: "",
        verifier: "",
        redirectUri: ssoUrls(deps.apiPublicUrl, organizationSlug).acsUrl,
        issuedAt: now().getTime(),
      };
      const encoded = encodeFlow(flow, deps.flowSecret);
      let url: string;

      try {
        // RelayState carries the signed flow so the cross-site ACS POST does not
        // depend on a SameSite=Lax cookie being sent by the browser.
        url = await samlClient(runtime).createLoginUrl(encoded);
      } catch (error) {
        connectionFailure(error);
      }

      return { redirectUrl: url, flow: encoded };
    },

    async completeSaml(input) {
      const cookieFlow = typeof input.flowCookie === "string" ? input.flowCookie : "";
      const relayFlow = input.relayState;
      const source = cookieFlow.length > 0 ? cookieFlow : relayFlow;
      const flow = decodeFlow(source, deps.flowSecret, now().getTime());

      if (
        !flow ||
        flow.provider !== "saml" ||
        flow.organizationSlug !== input.organizationSlug ||
        (cookieFlow.length > 0 && relayFlow.length > 0 && cookieFlow !== relayFlow)
      ) {
        throw invalidFlow();
      }

      const runtime = await resolveSaml(await loadRuntime(input.organizationSlug, "saml"));

      try {
        const profile = await samlClient(runtime).validateResponse(input.body);
        const claims = { ...profile.claims };

        if (typeof claims[runtime.attributeMapping.email] !== "string" && profile.email) {
          claims[runtime.attributeMapping.email] = profile.email;
        }

        if (typeof claims[runtime.attributeMapping.name] !== "string" && profile.name) {
          claims[runtime.attributeMapping.name] = profile.name;
        }

        const identity = identityFromClaims(claims, runtime.attributeMapping, runtime.roleMapping);

        identity.emailVerified = true;

        return await finish(runtime, identity, "saml");
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }

        throw loginFailed();
      }
    },

    async samlMetadata(organizationSlug) {
      try {
        const runtime = await resolveSaml(
          await loadRuntime(organizationSlug, "saml", { requireEnabled: false }),
        );

        return samlClient(runtime).metadata();
      } catch (error) {
        connectionFailure(error);
      }
    },
  };
}

function loggerLog(
  logger: Pick<Logger, "info"> | undefined,
  event: string,
  fields: Record<string, unknown>,
): void {
  logger?.info({ event, ...fields }, "SSO event");
}
