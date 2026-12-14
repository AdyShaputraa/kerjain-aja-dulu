import { AppError } from "../../lib/app-error.js";
import {
  ssoAttributeMappingSchema,
  ssoRoleMappingSchema,
  type SsoAttributeMapping,
  type SsoConfigView,
  type SsoRoleMapping,
  type SsoTestResponse,
  type UpdateSsoConfigRequest,
} from "../../lib/contracts/sso.js";
import { createRbacPolicy, type RbacPolicy } from "../rbac/rbac.policy.js";

import { SsoConnectionError, type OidcClient } from "./sso.oidc.js";
import { testSamlConnection, validateCertificates, type SamlMetadataResolver } from "./sso.saml.js";
import { assertSafeRemoteUrl } from "./sso.url.js";

import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { SecretBox } from "../../lib/secret-box.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type { SsoConfigRecord, SsoServiceRepository } from "./sso.repository.js";
import type { SsoProvider, SsoTestStatus } from "@prisma/client";
import type { Logger } from "pino";

export interface SsoAdminServiceDeps {
  repository: SsoServiceRepository;
  secretBox: SecretBox;
  oidc: OidcClient;
  samlMetadata: SamlMetadataResolver;
  apiPublicUrl: string;
  policy?: RbacPolicy;
  events?: DomainEventPublisher;
  audit?: AuditWriter;
  logger?: Pick<Logger, "info" | "warn">;
  now?: () => Date;
}

export interface SsoAdminService {
  getCurrent(context: AuthContext): Promise<SsoConfigView>;
  updateCurrent(context: AuthContext, input: UpdateSsoConfigRequest): Promise<SsoConfigView>;
  testCurrent(context: AuthContext): Promise<SsoTestResponse>;
}

export interface SsoUrls {
  metadataUrl: string;
  acsUrl: string;
}

const CONFIG_FIELDS = [
  "provider",
  "issuer",
  "clientId",
  "clientSecret",
  "metadataUrl",
  "ssoUrl",
  "certificate",
  "attributeMapping",
  "roleMapping",
] as const;

function incomplete(errors: { path: string; message: string }[]): AppError {
  return new AppError(400, "Validation Error", "The SSO configuration is incomplete.", {
    code: "SSO_CONFIG_INCOMPLETE",
    errors,
  });
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function ssoUrls(apiPublicUrl: string, organizationSlug: string): SsoUrls {
  const base = apiPublicUrl.replace(/\/+$/, "");
  const path = `${base}/api/v1/auth/sso/saml/${encodeURIComponent(organizationSlug)}`;

  return { metadataUrl: `${path}/metadata`, acsUrl: `${path}/acs` };
}

export function publicSsoConfig(record: SsoConfigRecord): SsoConfigView {
  return {
    provider: record.provider,
    enabled: record.enabled,
    enforced: record.enforced,
    issuer: record.issuer,
    clientId: record.clientId,
    hasClientSecret: record.clientSecretEncrypted !== null,
    metadataUrl: record.metadataUrl,
    ssoUrl: record.ssoUrl,
    certificate: record.certificate,
    attributeMapping: ssoAttributeMappingSchema.parse(record.attributeMapping ?? {}),
    roleMapping: ssoRoleMappingSchema.parse(record.roleMapping ?? {}),
    testedAt: record.testedAt ? record.testedAt.toISOString() : null,
    testStatus: record.testStatus,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

interface ResolvedConfig {
  provider: SsoProvider;
  enabled: boolean;
  enforced: boolean;
  issuer: string | null;
  clientId: string | null;
  clientSecretEncrypted: string | null;
  metadataUrl: string | null;
  ssoUrl: string | null;
  certificate: string | null;
  attributeMapping: SsoAttributeMapping;
  roleMapping: SsoRoleMapping;
}

export function createSsoAdminService(deps: SsoAdminServiceDeps): SsoAdminService {
  const policy = deps.policy ?? createRbacPolicy();
  const now = deps.now ?? (() => new Date());
  const logger = deps.logger;

  function decryptSecret(record: SsoConfigRecord): string {
    if (!record.clientSecretEncrypted) {
      throw incomplete([{ path: "clientSecret", message: "A client secret is required." }]);
    }

    try {
      return deps.secretBox.decrypt(record.clientSecretEncrypted);
    } catch {
      throw new AppError(
        409,
        "Conflict",
        "The stored client secret cannot be decrypted. Save the configuration again.",
        { code: "SSO_SECRET_UNREADABLE" },
      );
    }
  }

  function mergeConfig(
    existing: SsoConfigRecord | null,
    input: UpdateSsoConfigRequest,
  ): ResolvedConfig {
    const provider = input.provider ?? existing?.provider ?? "oidc";
    const attributeMapping = input.attributeMapping
      ? ssoAttributeMappingSchema.parse(input.attributeMapping)
      : ssoAttributeMappingSchema.parse(existing?.attributeMapping ?? {});
    const roleMapping = input.roleMapping
      ? ssoRoleMappingSchema.parse(input.roleMapping)
      : ssoRoleMappingSchema.parse(existing?.roleMapping ?? {});
    const certificate = input.certificate ?? existing?.certificate ?? null;

    if (input.certificate) {
      try {
        validateCertificates(input.certificate);
      } catch (error) {
        throw incomplete([
          {
            path: "certificate",
            message: error instanceof Error ? error.message : "The certificate is invalid.",
          },
        ]);
      }
    }

    if (input.ssoUrl) {
      try {
        assertSafeRemoteUrl(input.ssoUrl, { allowHttp: process.env["NODE_ENV"] !== "production" });
      } catch (error) {
        throw incomplete([
          {
            path: "ssoUrl",
            message: error instanceof Error ? error.message : "Enter a valid SSO URL.",
          },
        ]);
      }
    }

    if (input.metadataUrl) {
      try {
        assertSafeRemoteUrl(input.metadataUrl, {
          allowHttp: process.env["NODE_ENV"] !== "production",
        });
      } catch (error) {
        throw incomplete([
          {
            path: "metadataUrl",
            message: error instanceof Error ? error.message : "Enter a valid metadata URL.",
          },
        ]);
      }
    }

    if (input.issuer && provider === "oidc") {
      try {
        assertSafeRemoteUrl(input.issuer, { allowHttp: process.env["NODE_ENV"] !== "production" });
      } catch (error) {
        throw incomplete([
          {
            path: "issuer",
            message: error instanceof Error ? error.message : "Enter a valid issuer URL.",
          },
        ]);
      }
    }

    return {
      provider,
      enabled: input.enabled ?? existing?.enabled ?? false,
      enforced: input.enforced ?? existing?.enforced ?? false,
      issuer: input.issuer ?? existing?.issuer ?? null,
      clientId: input.clientId ?? existing?.clientId ?? null,
      clientSecretEncrypted: input.clientSecret
        ? deps.secretBox.encrypt(input.clientSecret)
        : (existing?.clientSecretEncrypted ?? null),
      metadataUrl: input.metadataUrl ?? existing?.metadataUrl ?? null,
      ssoUrl: input.ssoUrl ?? existing?.ssoUrl ?? null,
      certificate,
      attributeMapping,
      roleMapping,
    };
  }

  function assertComplete(config: ResolvedConfig): void {
    const errors: { path: string; message: string }[] = [];

    if (config.provider === "oidc") {
      if (!config.issuer) {
        errors.push({ path: "issuer", message: "An OIDC issuer is required." });
      }

      if (!config.clientId) {
        errors.push({ path: "clientId", message: "A client ID is required." });
      }

      if (!config.clientSecretEncrypted) {
        errors.push({ path: "clientSecret", message: "A client secret is required." });
      }

      if (config.issuer && !isHttpUrl(config.issuer)) {
        errors.push({ path: "issuer", message: "Enter a valid issuer URL." });
      }
    } else {
      const hasMetadata = Boolean(config.metadataUrl);
      const hasDirect = Boolean(config.ssoUrl && config.certificate);

      if (!hasMetadata && !hasDirect) {
        errors.push({
          path: "metadataUrl",
          message: "Provide a metadata URL or both an SSO URL and certificate.",
        });
      }

      if (!config.certificate && !hasMetadata) {
        errors.push({ path: "certificate", message: "An IdP signing certificate is required." });
      }
    }

    if (errors.length > 0) {
      throw incomplete(errors);
    }
  }

  async function loadRecord(context: AuthContext): Promise<SsoConfigRecord | null> {
    return deps.repository.findByOrganizationId(context.organizationId);
  }

  function assertTested(record: SsoConfigRecord): void {
    if (record.testedAt === null || record.testStatus !== "success") {
      throw new AppError(
        400,
        "Bad Request",
        "Test the SSO connection successfully before enabling enforcement.",
        { code: "SSO_ENFORCEMENT_NOT_READY" },
      );
    }
  }

  function configChanged(input: UpdateSsoConfigRequest): boolean {
    return CONFIG_FIELDS.some((field) => input[field] !== undefined);
  }

  return {
    async getCurrent(context) {
      policy.authorize(context.role, "sso:read");

      const record = await loadRecord(context);

      if (!record) {
        throw new AppError(404, "Not Found", "SSO is not configured for this organization.", {
          code: "SSO_NOT_CONFIGURED",
        });
      }

      return publicSsoConfig(record);
    },

    async updateCurrent(context, input) {
      policy.authorize(context.role, "sso:manage");

      const existing = await loadRecord(context);
      const changingConfig = configChanged(input);
      const nextEnforced = input.enforced ?? existing?.enforced ?? false;

      if (changingConfig && existing?.enforced) {
        throw new AppError(
          409,
          "Conflict",
          "Disable SSO enforcement before changing the configuration.",
          { code: "SSO_ENFORCEMENT_LOCKED" },
        );
      }

      const merged = mergeConfig(existing, input);

      assertComplete(merged);

      if (nextEnforced) {
        if (!merged.enabled) {
          throw new AppError(400, "Bad Request", "Enable SSO before enforcing it.", {
            code: "SSO_ENFORCEMENT_DISABLED",
          });
        }

        if (!existing?.enforced && input.confirmEnforcement !== true) {
          throw new AppError(
            400,
            "Bad Request",
            "Confirm that organization members will be required to use SSO.",
            { code: "SSO_ENFORCEMENT_CONFIRMATION_REQUIRED" },
          );
        }

        if (!existing || changingConfig) {
          throw new AppError(
            400,
            "Bad Request",
            "Test the SSO connection successfully before enabling enforcement.",
            { code: "SSO_ENFORCEMENT_NOT_READY" },
          );
        }

        assertTested(existing);
      }

      const record = await deps.repository.upsert(context.organizationId, {
        provider: merged.provider,
        enabled: merged.enabled,
        enforced: merged.enforced,
        ...(merged.issuer !== null ? { issuer: merged.issuer } : {}),
        ...(merged.clientId !== null ? { clientId: merged.clientId } : {}),
        ...(merged.clientSecretEncrypted !== null
          ? { clientSecretEncrypted: merged.clientSecretEncrypted }
          : {}),
        ...(merged.metadataUrl !== null ? { metadataUrl: merged.metadataUrl } : {}),
        ...(merged.ssoUrl !== null ? { ssoUrl: merged.ssoUrl } : {}),
        ...(merged.certificate !== null ? { certificate: merged.certificate } : {}),
        attributeMapping: merged.attributeMapping,
        roleMapping: merged.roleMapping,
        resetTest: changingConfig,
      });

      if (merged.enforced && !existing?.enforced) {
        deps.events?.publish({
          name: "auth.sso.enforcement_enabled",
          organizationId: context.organizationId,
          actorId: context.userId,
          occurredAt: now(),
          payload: { provider: merged.provider },
        });
      }

      deps.events?.publish({
        name: "auth.sso.config_updated",
        organizationId: context.organizationId,
        actorId: context.userId,
        occurredAt: now(),
        payload: {
          provider: merged.provider,
          enabled: merged.enabled,
          enforced: merged.enforced,
        },
      });

      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "sso.config_updated",
        entityType: "sso_config",
        entityId: record.id,
        metadata: {
          provider: merged.provider,
          enabled: merged.enabled,
          enforced: merged.enforced,
        },
      });

      logger?.info(
        {
          event: "sso.config_updated",
          organizationId: context.organizationId,
          actorId: context.userId,
          provider: merged.provider,
          enabled: merged.enabled,
          enforced: merged.enforced,
        },
        "SSO event",
      );

      return publicSsoConfig(record);
    },

    async testCurrent(context) {
      policy.authorize(context.role, "sso:manage");

      const record = await loadRecord(context);

      if (!record) {
        throw new AppError(404, "Not Found", "SSO is not configured for this organization.", {
          code: "SSO_NOT_CONFIGURED",
        });
      }

      const merged = mergeConfig(record, {});

      assertComplete(merged);

      const urls = ssoUrls(deps.apiPublicUrl, context.organizationSlug);
      const clientSecret = merged.provider === "oidc" ? decryptSecret(record) : null;
      let checks: { name: string; ok: boolean }[] = [];
      let status: SsoTestStatus = "success";
      let message = "The SSO connection works.";

      try {
        if (merged.provider === "oidc") {
          checks = await deps.oidc.test({
            issuer: merged.issuer as string,
            clientId: merged.clientId as string,
            clientSecret: clientSecret as string,
          });
        } else {
          const metadata = merged.metadataUrl
            ? await deps.samlMetadata.resolve(merged.metadataUrl)
            : null;

          checks = await testSamlConnection(
            {
              issuer: urls.metadataUrl,
              callbackUrl: urls.acsUrl,
              ssoUrl: merged.ssoUrl ?? "",
              idpIssuer: merged.issuer,
              certificate: merged.certificate ?? "",
            },
            metadata,
          );
        }
      } catch (error) {
        status = "failed";
        message =
          error instanceof SsoConnectionError
            ? error.message
            : "The SSO connection could not be verified.";
        checks = checks.length > 0 ? checks : [{ name: "connection", ok: false }];
      }

      const testedAt = now();
      const updated = await deps.repository.markTested(context.organizationId, status, testedAt);

      deps.events?.publish({
        name: "auth.sso.config_tested",
        organizationId: context.organizationId,
        actorId: context.userId,
        occurredAt: testedAt,
        payload: { provider: merged.provider, status },
      });

      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "sso.config_tested",
        entityType: "sso_config",
        entityId: updated.id,
        metadata: { provider: merged.provider, status },
      });

      logger?.info(
        {
          event: "sso.config_tested",
          organizationId: context.organizationId,
          actorId: context.userId,
          provider: merged.provider,
          status,
        },
        "SSO event",
      );

      return {
        status,
        message,
        checks,
        testedAt: testedAt.toISOString(),
      };
    },
  };
}
