import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { createSecretBox } from "../src/lib/secret-box";
import { createSsoAdminService } from "../src/modules/sso/sso.service";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { AuditWriter } from "../src/modules/audit/audit.service";
import type {
  SsoConfigRecord,
  SsoServiceRepository,
  SsoConfigWrite,
} from "../src/modules/sso/sso.repository";
import type { SsoAdminServiceDeps } from "../src/modules/sso/sso.service";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const certificate = readFileSync(new URL("./fixtures/saml/idp-cert.pem", import.meta.url), "utf8");
const box = createSecretBox("sso-admin-test-key");
const now = new Date("2026-12-14T10:00:00.000Z");

function context(role: AuthContext["role"] = "owner"): AuthContext {
  return {
    userId: "11111111-1111-4111-8111-111111111111",
    membershipId: "22222222-2222-4222-8222-222222222222",
    organizationId: "33333333-3333-4333-8333-333333333333",
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant: { organizationId: "33333333-3333-4333-8333-333333333333" } as AuthContext["tenant"],
  };
}

function record(overrides: Partial<SsoConfigRecord> = {}): SsoConfigRecord {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    organizationId: context().organizationId,
    provider: "oidc",
    enabled: true,
    enforced: false,
    issuer: "https://idp.example.com",
    clientId: "client-id",
    clientSecretEncrypted: box.encrypt("super-secret"),
    metadataUrl: null,
    ssoUrl: null,
    certificate: null,
    attributeMapping: { email: "email", name: "name" },
    roleMapping: { claim: "groups", rules: [] },
    testedAt: null,
    testStatus: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function createRepository(initial: SsoConfigRecord | null = null) {
  let current = initial;
  const writes: SsoConfigWrite[] = [];

  const repository = {
    findByOrganizationId: vi.fn(async () => current),
    upsert: vi.fn(async (_organizationId: string, input: SsoConfigWrite) => {
      writes.push(input);
      current = {
        ...record({
          ...(current ?? {}),
          provider: input.provider ?? current?.provider ?? "oidc",
          enabled: input.enabled ?? current?.enabled ?? false,
          enforced: input.enforced ?? current?.enforced ?? false,
          issuer: input.issuer ?? current?.issuer ?? null,
          clientId: input.clientId ?? current?.clientId ?? null,
          clientSecretEncrypted:
            input.clientSecretEncrypted ?? current?.clientSecretEncrypted ?? null,
          metadataUrl: input.metadataUrl ?? current?.metadataUrl ?? null,
          ssoUrl: input.ssoUrl ?? current?.ssoUrl ?? null,
          certificate: input.certificate ?? current?.certificate ?? null,
          attributeMapping: input.attributeMapping ?? current?.attributeMapping ?? {},
          roleMapping: input.roleMapping ?? current?.roleMapping ?? {},
        }),
        ...(input.resetTest ? { testedAt: null, testStatus: null } : {}),
      };

      return current;
    }),
    markTested: vi.fn(async (_organizationId: string, status, testedAt) => {
      current = { ...(current as SsoConfigRecord), testStatus: status, testedAt };

      return current;
    }),
  } as unknown as SsoServiceRepository;

  return { repository, writes };
}

function createService(
  overrides: Partial<SsoAdminServiceDeps> = {},
  initial: SsoConfigRecord | null = null,
) {
  const { repository, writes } = createRepository(initial);
  const events: DomainEventPublisher = { publish: vi.fn() };
  const audit: AuditWriter = { record: vi.fn(async () => undefined) };
  const oidc = {
    discover: vi.fn(),
    test: vi.fn(async () => [
      { name: "discovery", ok: true },
      { name: "jwks", ok: true },
    ]),
    exchange: vi.fn(),
  };
  const samlMetadata = {
    resolve: vi.fn(async () => ({
      entityId: "https://idp.example.com/metadata",
      ssoUrl: "https://idp.example.com/sso",
      certificates: [certificate],
    })),
  };
  const service = createSsoAdminService({
    repository,
    secretBox: box,
    oidc,
    samlMetadata,
    apiPublicUrl: "https://api.example.com",
    events,
    audit,
    now: () => now,
    ...overrides,
  });

  return { service, repository, writes, events, audit, oidc, samlMetadata };
}

describe("SSO admin service", () => {
  it("returns the configuration without the encrypted secret", async () => {
    const { service } = createService({}, record());

    const config = await service.getCurrent(context());

    expect(config).toMatchObject({
      provider: "oidc",
      issuer: "https://idp.example.com",
      clientId: "client-id",
      hasClientSecret: true,
      enabled: true,
    });
    expect(config).not.toHaveProperty("clientSecret");
    expect(config).not.toHaveProperty("clientSecretEncrypted");
  });

  it("rejects non-owner reads and writes", async () => {
    const { service, writes } = createService({}, record());

    await expect(service.getCurrent(context("admin"))).rejects.toMatchObject({ status: 403 });
    await expect(
      service.updateCurrent(context("member"), { enabled: false }),
    ).rejects.toMatchObject({ status: 403 });
    expect(writes).toHaveLength(0);
  });

  it("stores an OIDC client secret encrypted and resets the connection test", async () => {
    const { service, writes } = createService({}, null);

    const config = await service.updateCurrent(context(), {
      provider: "oidc",
      enabled: true,
      issuer: "https://idp.example.com",
      clientId: "client-id",
      clientSecret: "super-secret",
    });

    expect(config.hasClientSecret).toBe(true);
    expect(writes[0]?.clientSecretEncrypted).toBeDefined();
    expect(box.decrypt(writes[0]?.clientSecretEncrypted as string)).toBe("super-secret");
    expect(writes[0]?.resetTest).toBe(true);
  });

  it("returns field errors when required OIDC fields are missing", async () => {
    const { service } = createService({}, null);

    await expect(
      service.updateCurrent(context(), {
        provider: "oidc",
        enabled: true,
        issuer: "https://idp.example.com",
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "SSO_CONFIG_INCOMPLETE",
    });
  });

  it("validates the SAML certificate and required endpoints", async () => {
    const { service } = createService({}, null);

    await expect(
      service.updateCurrent(context(), {
        provider: "saml",
        enabled: true,
        certificate: "not-a-certificate",
        ssoUrl: "https://idp.example.com/sso",
      }),
    ).rejects.toMatchObject({ code: "SSO_CONFIG_INCOMPLETE" });

    await expect(
      service.updateCurrent(context(), {
        provider: "saml",
        enabled: true,
        certificate,
      }),
    ).rejects.toMatchObject({ code: "SSO_CONFIG_INCOMPLETE" });
  });

  it("requires a confirmation and a successful test before enforcement", async () => {
    const { service } = createService({}, record({ testedAt: null, testStatus: null }));

    await expect(service.updateCurrent(context(), { enforced: true })).rejects.toMatchObject({
      code: "SSO_ENFORCEMENT_CONFIRMATION_REQUIRED",
    });

    await expect(
      service.updateCurrent(context(), { enforced: true, confirmEnforcement: true }),
    ).rejects.toMatchObject({ code: "SSO_ENFORCEMENT_NOT_READY" });
  });

  it("enables enforcement when the stored configuration passed a test", async () => {
    const { service, events, audit } = createService(
      {},
      record({ testedAt: now, testStatus: "success" }),
    );

    const config = await service.updateCurrent(context(), {
      enforced: true,
      confirmEnforcement: true,
    });

    expect(config.enforced).toBe(true);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "auth.sso.enforcement_enabled" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sso.config_updated" }),
    );
  });

  it("locks configuration changes while enforcement is active", async () => {
    const { service } = createService(
      {},
      record({ enforced: true, testedAt: now, testStatus: "success" }),
    );

    await expect(
      service.updateCurrent(context(), { issuer: "https://new-idp.example.com" }),
    ).rejects.toMatchObject({ code: "SSO_ENFORCEMENT_LOCKED" });
  });

  it("requires a tested configuration and refuses unsafe URLs", async () => {
    const { service } = createService({}, record());

    await expect(service.testCurrent(context("admin"))).rejects.toMatchObject({ status: 403 });

    const { service: missing } = createService({}, null);

    await expect(missing.testCurrent(context())).rejects.toMatchObject({
      code: "SSO_NOT_CONFIGURED",
    });

    const { service: unsafe } = createService({}, record({ ssoUrl: "ftp://idp.example.com" }));

    await expect(
      unsafe.updateCurrent(context(), { metadataUrl: "ftp://idp.example.com" }),
    ).rejects.toMatchObject({ code: "SSO_CONFIG_INCOMPLETE" });
  });

  it("records a successful OIDC connection test", async () => {
    const { service, repository, oidc, events, audit } = createService({}, record());

    const result = await service.testCurrent(context());

    expect(oidc.test).toHaveBeenCalledWith({
      issuer: "https://idp.example.com",
      clientId: "client-id",
      clientSecret: "super-secret",
    });
    expect(repository.markTested).toHaveBeenCalledWith(context().organizationId, "success", now);
    expect(result).toMatchObject({ status: "success", testedAt: now.toISOString() });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "auth.sso.config_tested" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sso.config_tested" }),
    );
  });

  it("stores a failed OIDC connection test without leaking the secret", async () => {
    const { service, repository, oidc } = createService({}, record());
    const { SsoConnectionError } = await import("../src/modules/sso/sso.oidc");

    oidc.test.mockRejectedValueOnce(
      new SsoConnectionError("OIDC_UNREACHABLE", "The identity provider could not be reached."),
    );

    const result = await service.testCurrent(context());

    expect(result.status).toBe("failed");
    expect(result.message).toBe("The identity provider could not be reached.");
    expect(JSON.stringify(result)).not.toContain("super-secret");
    expect(repository.markTested).toHaveBeenCalledWith(context().organizationId, "failed", now);
  });

  it("tests a SAML configuration through its metadata URL", async () => {
    const { service, samlMetadata } = createService(
      {},
      record({
        provider: "saml",
        issuer: null,
        clientId: null,
        clientSecretEncrypted: null,
        metadataUrl: "https://idp.example.com/metadata",
        certificate: null,
      }),
    );

    const result = await service.testCurrent(context());

    expect(samlMetadata.resolve).toHaveBeenCalledWith("https://idp.example.com/metadata");
    expect(result).toMatchObject({ status: "success" });
    expect(result.checks).toEqual(
      expect.arrayContaining([
        { name: "metadata", ok: true },
        { name: "certificate", ok: true },
      ]),
    );
  });

  it("rejects an unreadable secret and an incomplete SAML config during tests", async () => {
    const { service } = createService(
      {},
      record({ clientSecretEncrypted: "not-a-valid-secret-payload" }),
    );

    await expect(service.testCurrent(context())).rejects.toMatchObject({
      code: "SSO_SECRET_UNREADABLE",
    });

    const { service: saml } = createService(
      {},
      record({
        provider: "saml",
        clientSecretEncrypted: null,
        metadataUrl: null,
        ssoUrl: null,
        certificate: null,
      }),
    );

    await expect(saml.testCurrent(context())).rejects.toMatchObject({
      code: "SSO_CONFIG_INCOMPLETE",
    });
  });

  it("reports unknown test failures as a generic failure", async () => {
    const { service, oidc } = createService({}, record());

    oidc.test.mockRejectedValueOnce(new Error("socket hang up"));

    const result = await service.testCurrent(context());

    expect(result.status).toBe("failed");
    expect(result.message).toBe("The SSO connection could not be verified.");
    expect(result.checks).toEqual([{ name: "connection", ok: false }]);
  });

  it("does not clear existing fields when only enforcement changes", async () => {
    const existing = record({
      provider: "saml",
      issuer: "https://idp.example.com/metadata",
      clientSecretEncrypted: null,
      ssoUrl: "https://idp.example.com/sso",
      certificate,
      testedAt: now,
      testStatus: "success",
    });
    const { service, writes } = createService({}, existing);

    await service.updateCurrent(context(), { enforced: true, confirmEnforcement: true });

    expect(writes[0]?.ssoUrl).toBe(existing.ssoUrl);
    expect(writes[0]?.certificate).toBe(existing.certificate);
    expect(writes[0]?.resetTest).toBe(false);
  });
});
