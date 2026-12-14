import { readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { createSecretBox } from "../src/lib/secret-box";
import { createSsoLoginService } from "../src/modules/sso/sso-login.service";
import { decodeFlow } from "../src/modules/sso/sso.flow";
import { SsoConnectionError } from "../src/modules/sso/sso.oidc";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { AuditWriter } from "../src/modules/audit/audit.service";
import type { SsoLoginServiceDeps } from "../src/modules/sso/sso-login.service";
import type {
  SsoConfigRecord,
  SsoIdentityUserRecord,
  SsoMembershipRecord,
  SsoOrganizationRecord,
  SsoServiceRepository,
} from "../src/modules/sso/sso.repository";

const certificate = readFileSync(new URL("./fixtures/saml/idp-cert.pem", import.meta.url), "utf8");
const box = createSecretBox("sso-login-test-key");
const flowSecret = "flow-secret";
const now = new Date("2026-12-14T10:00:00.000Z");
const organization: SsoOrganizationRecord = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Acme",
  slug: "acme",
  allowedEmailDomains: ["acme.test"],
  defaultRole: "member",
};
const userId = "55555555-5555-4555-8555-555555555555";

function config(overrides: Partial<SsoConfigRecord> = {}): SsoConfigRecord {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    organizationId: organization.id,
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
    roleMapping: {
      claim: "groups",
      rules: [{ value: "admins", role: "admin" }],
      defaultRole: "viewer",
    },
    testedAt: now,
    testStatus: "success",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

interface FakeState {
  config: SsoConfigRecord | null;
  users: SsoIdentityUserRecord[];
  memberships: Map<string, SsoMembershipRecord>;
  createProvisionedUser: ReturnType<typeof vi.fn>;
  ensureMembership: ReturnType<typeof vi.fn>;
  activateMembership: ReturnType<typeof vi.fn>;
  updateMembershipRole: ReturnType<typeof vi.fn>;
  markEmailVerified: ReturnType<typeof vi.fn>;
}

function createRepository(
  initial: {
    config?: SsoConfigRecord | null;
    users?: SsoIdentityUserRecord[];
    memberships?: Map<string, SsoMembershipRecord>;
  } = {},
) {
  const state: FakeState = {
    config: initial.config === undefined ? config() : initial.config,
    users: initial.users ?? [],
    memberships: initial.memberships ?? new Map(),
    createProvisionedUser: vi.fn(async (input) => {
      state.users.push({
        id: userId,
        email: input.email,
        name: input.name,
        emailVerifiedAt: input.now,
        deletedAt: null,
      });
      state.memberships.set(`${input.organizationId}:${userId}`, {
        id: "membership-created",
        role: input.role,
        status: "active",
      });

      return { userId, membershipId: "membership-created" };
    }),
    ensureMembership: vi.fn(async (input) => {
      state.memberships.set(`${input.organizationId}:${input.userId}`, {
        id: "membership-ensured",
        role: input.role,
        status: "active",
      });

      return { membershipId: "membership-ensured", created: true };
    }),
    activateMembership: vi.fn(async (membershipId: string) => {
      for (const [key, membership] of state.memberships) {
        if (membership.id === membershipId) {
          state.memberships.set(key, { ...membership, status: "active" });
        }
      }
    }),
    updateMembershipRole: vi.fn(async (membershipId: string, role) => {
      for (const [key, membership] of state.memberships) {
        if (membership.id === membershipId) {
          state.memberships.set(key, { ...membership, role });
        }
      }
    }),
    markEmailVerified: vi.fn(async (id: string, at: Date) => {
      state.users = state.users.map((user) =>
        user.id === id ? { ...user, emailVerifiedAt: at } : user,
      );
    }),
  };

  const repository = {
    findOrganizationBySlug: vi.fn(async (slug: string) =>
      slug === organization.slug ? organization : null,
    ),
    findByOrganizationId: vi.fn(async (organizationId: string) =>
      state.config?.organizationId === organizationId ? state.config : null,
    ),
    findUserByEmail: vi.fn(
      async (email: string) => state.users.find((user) => user.email === email) ?? null,
    ),
    findMembership: vi.fn(
      async (organizationId: string, id: string) =>
        state.memberships.get(`${organizationId}:${id}`) ?? null,
    ),
    createProvisionedUser: state.createProvisionedUser,
    ensureMembership: state.ensureMembership,
    activateMembership: state.activateMembership,
    updateMembershipRole: state.updateMembershipRole,
    markEmailVerified: state.markEmailVerified,
    listEnforcedMemberships: vi.fn(async () => []),
    upsert: vi.fn(),
    markTested: vi.fn(),
  } as unknown as SsoServiceRepository;

  return { repository, state };
}

function createService(
  overrides: Partial<SsoLoginServiceDeps> = {},
  initial: Parameters<typeof createRepository>[0] = {},
) {
  const { repository, state } = createRepository(initial);
  const claims = {
    email: "new-user@acme.test",
    email_verified: true,
    name: "New User",
    groups: ["admins"],
  };
  const oidc = {
    discover: vi.fn(async (issuer: string) => ({
      issuer,
      authorizationEndpoint: "https://idp.example.com/authorize",
      tokenEndpoint: "https://idp.example.com/token",
      jwksUri: "https://idp.example.com/jwks",
    })),
    test: vi.fn(),
    exchange: vi.fn(async () => claims as Record<string, unknown>),
  };
  const samlMetadata = {
    resolve: vi.fn(async () => ({
      entityId: "https://idp.example.com/metadata",
      ssoUrl: "https://idp.example.com/sso",
      certificates: [certificate],
    })),
  };
  const sessions = {
    issueSessionForUser: vi.fn(async (id: string) => ({
      accessToken: "access-token",
      refreshToken: "refresh-token",
      expiresIn: 900,
      user: {
        id,
        email: "new-user@acme.test",
        name: "New User",
        locale: "id",
        timezone: "UTC",
      },
    })),
  };
  const events: DomainEventPublisher = { publish: vi.fn() };
  const audit: AuditWriter = { record: vi.fn(async () => undefined) };
  const service = createSsoLoginService({
    repository,
    secretBox: box,
    oidc,
    samlMetadata,
    sessions,
    apiPublicUrl: "https://api.example.com",
    webUrl: "https://app.example.com",
    flowSecret,
    events,
    audit,
    now: () => now,
    ...overrides,
  });

  return { service, repository, state, oidc, samlMetadata, sessions, events, audit, claims };
}

describe("SSO login service", () => {
  it("exposes only the provider and enforcement state publicly", async () => {
    const { service } = createService();

    await expect(service.publicStatus("acme")).resolves.toEqual({
      organizationName: "Acme",
      provider: "oidc",
      enforced: false,
    });

    const { service: disabled } = createService({}, { config: config({ enabled: false }) });

    await expect(disabled.publicStatus("acme")).rejects.toMatchObject({
      code: "SSO_NOT_CONFIGURED",
    });
  });

  it("builds a PKCE authorization redirect with state and nonce", async () => {
    const { service, oidc } = createService();

    const result = await service.startOidc("acme");
    const url = new URL(result.redirectUrl);
    const flow = decodeFlow(result.flow, flowSecret, now.getTime());

    expect(oidc.discover).toHaveBeenCalledWith("https://idp.example.com");
    expect(url.origin + url.pathname).toBe("https://idp.example.com/authorize");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe(flow?.state);
    expect(url.searchParams.get("nonce")).toBe(flow?.nonce);
    expect(flow).toMatchObject({
      organizationSlug: "acme",
      provider: "oidc",
      nonce: expect.any(String),
    });
  });

  it("provisions a new user and maps the SSO role", async () => {
    const { service, state, events, audit } = createService();
    const started = await service.startOidc("acme");
    const flow = decodeFlow(started.flow, flowSecret, now.getTime());

    const result = await service.completeOidc({
      organizationSlug: "acme",
      code: "code",
      state: flow?.state as string,
      flowCookie: started.flow,
    });

    expect(state.createProvisionedUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "new-user@acme.test",
        organizationId: organization.id,
        role: "admin",
        now,
      }),
    );
    expect(result.session.accessToken).toBe("access-token");
    expect(result.redirectUrl).toBe("https://app.example.com/auth/callback?status=ok");
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "auth.sso.user_provisioned" }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "auth.sso.login" }),
    );
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "sso.login" }));
  });

  it("links an existing user, verifies the email, and activates an invitation", async () => {
    const existing: SsoIdentityUserRecord = {
      id: userId,
      email: "new-user@acme.test",
      name: "Existing",
      emailVerifiedAt: null,
      deletedAt: null,
    };
    const { service, state } = createService(
      {},
      {
        users: [existing],
        memberships: new Map([
          [
            `${organization.id}:${userId}`,
            { id: "membership-1", role: "viewer", status: "invited" },
          ],
        ]),
      },
    );
    const started = await service.startOidc("acme");
    const flow = decodeFlow(started.flow, flowSecret, now.getTime());

    await service.completeOidc({
      organizationSlug: "acme",
      code: "code",
      state: flow?.state as string,
      flowCookie: started.flow,
    });

    expect(state.markEmailVerified).toHaveBeenCalledWith(userId, now);
    expect(state.activateMembership).toHaveBeenCalledWith("membership-1");
    expect(state.updateMembershipRole).toHaveBeenCalledWith("membership-1", "admin");
    expect(state.createProvisionedUser).not.toHaveBeenCalled();
  });

  it("never demotes an existing owner automatically", async () => {
    const { service, state } = createService(
      {},
      {
        users: [
          {
            id: userId,
            email: "new-user@acme.test",
            name: "Owner",
            emailVerifiedAt: now,
            deletedAt: null,
          },
        ],
        memberships: new Map([
          [`${organization.id}:${userId}`, { id: "membership-1", role: "owner", status: "active" }],
        ]),
      },
    );
    const started = await service.startOidc("acme");
    const flow = decodeFlow(started.flow, flowSecret, now.getTime());

    await service.completeOidc({
      organizationSlug: "acme",
      code: "code",
      state: flow?.state as string,
      flowCookie: started.flow,
    });

    expect(state.updateMembershipRole).not.toHaveBeenCalled();
  });

  it("rejects unverified emails, foreign domains, and suspended memberships", async () => {
    const unverified = createService();
    unverified.claims.email_verified = false;
    const started = await unverified.service.startOidc("acme");
    const flow = decodeFlow(started.flow, flowSecret, now.getTime());

    await expect(
      unverified.service.completeOidc({
        organizationSlug: "acme",
        code: "code",
        state: flow?.state as string,
        flowCookie: started.flow,
      }),
    ).rejects.toMatchObject({ code: "SSO_EMAIL_NOT_VERIFIED" });

    const foreign = createService();
    foreign.claims.email = "someone@other.test";
    const foreignStart = await foreign.service.startOidc("acme");
    const foreignFlow = decodeFlow(foreignStart.flow, flowSecret, now.getTime());

    await expect(
      foreign.service.completeOidc({
        organizationSlug: "acme",
        code: "code",
        state: foreignFlow?.state as string,
        flowCookie: foreignStart.flow,
      }),
    ).rejects.toMatchObject({ code: "SSO_DOMAIN_NOT_ALLOWED" });

    const suspended = createService(
      {},
      {
        users: [
          {
            id: userId,
            email: "new-user@acme.test",
            name: "Suspended",
            emailVerifiedAt: now,
            deletedAt: null,
          },
        ],
        memberships: new Map([
          [
            `${organization.id}:${userId}`,
            { id: "membership-1", role: "member", status: "suspended" },
          ],
        ]),
      },
    );
    const suspendedStart = await suspended.service.startOidc("acme");
    const suspendedFlow = decodeFlow(suspendedStart.flow, flowSecret, now.getTime());

    await expect(
      suspended.service.completeOidc({
        organizationSlug: "acme",
        code: "code",
        state: suspendedFlow?.state as string,
        flowCookie: suspendedStart.flow,
      }),
    ).rejects.toMatchObject({ code: "SSO_MEMBERSHIP_SUSPENDED" });
  });

  it("rejects an invalid or replayed state", async () => {
    const { service } = createService();

    await expect(
      service.completeOidc({
        organizationSlug: "acme",
        code: "code",
        state: "wrong",
        flowCookie: "tampered",
      }),
    ).rejects.toMatchObject({ code: "SSO_STATE_INVALID" });

    const started = await service.startOidc("acme");

    await expect(
      service.completeOidc({
        organizationSlug: "other",
        code: "code",
        state: decodeFlow(started.flow, flowSecret, now.getTime())?.state as string,
        flowCookie: started.flow,
      }),
    ).rejects.toMatchObject({ code: "SSO_STATE_INVALID" });
  });

  it("maps provider failures to a generic login error", async () => {
    const { service, oidc } = createService();
    const started = await service.startOidc("acme");
    const flow = decodeFlow(started.flow, flowSecret, now.getTime());

    oidc.exchange.mockRejectedValueOnce(
      new SsoConnectionError("OIDC_TOKEN_INVALID", "Invalid signature."),
    );

    await expect(
      service.completeOidc({
        organizationSlug: "acme",
        code: "code",
        state: flow?.state as string,
        flowCookie: started.flow,
      }),
    ).rejects.toMatchObject({ code: "SSO_LOGIN_FAILED" });
  });

  it("signals when the OIDC configuration is incomplete", async () => {
    const { service } = createService({}, { config: config({ clientSecretEncrypted: null }) });

    await expect(service.startOidc("acme")).rejects.toMatchObject({
      code: "SSO_CONFIG_INCOMPLETE",
    });
  });

  it("starts a SAML login from a direct SSO URL and returns metadata", async () => {
    const { service } = createService(
      {},
      {
        config: config({
          provider: "saml",
          issuer: null,
          clientId: null,
          clientSecretEncrypted: null,
          ssoUrl: "https://idp.example.com/sso",
          certificate,
        }),
      },
    );

    const started = await service.startSaml("acme");
    const url = new URL(started.redirectUrl);
    const flow = decodeFlow(started.flow, flowSecret, now.getTime());
    const metadata = await service.samlMetadata("acme");

    expect(url.origin + url.pathname).toBe("https://idp.example.com/sso");
    expect(url.searchParams.get("SAMLRequest")).toBeTruthy();
    expect(flow).toMatchObject({ provider: "saml", organizationSlug: "acme" });
    expect(metadata).toContain("EntityDescriptor");
    expect(metadata).toContain("https://api.example.com/api/v1/auth/sso/saml/acme/acs");
  });

  it("uses metadata to resolve SAML endpoints", async () => {
    const { service, samlMetadata } = createService(
      {},
      {
        config: config({
          provider: "saml",
          clientSecretEncrypted: null,
          metadataUrl: "https://idp.example.com/metadata.xml",
          ssoUrl: null,
          certificate: null,
        }),
      },
    );

    const started = await service.startSaml("acme");
    const url = new URL(started.redirectUrl);

    expect(samlMetadata.resolve).toHaveBeenCalledWith("https://idp.example.com/metadata.xml");
    expect(url.origin + url.pathname).toBe("https://idp.example.com/sso");
  });

  it("rejects an invalid SAML response with a generic error", async () => {
    const { service } = createService(
      {},
      {
        config: config({
          provider: "saml",
          clientSecretEncrypted: null,
          ssoUrl: "https://idp.example.com/sso",
          certificate,
        }),
      },
    );
    const started = await service.startSaml("acme");

    await expect(
      service.completeSaml({
        organizationSlug: "acme",
        relayState: started.flow,
        flowCookie: started.flow,
        body: { SAMLResponse: "not-a-saml-response" },
      }),
    ).rejects.toMatchObject({ code: "SSO_LOGIN_FAILED" });
  });

  it("rejects an incomplete SAML configuration and a disabled provider", async () => {
    const { service } = createService(
      {},
      {
        config: config({
          provider: "saml",
          clientSecretEncrypted: null,
          metadataUrl: null,
          ssoUrl: null,
          certificate: null,
        }),
      },
    );

    await expect(service.startSaml("acme")).rejects.toMatchObject({
      code: "SSO_CONFIG_INCOMPLETE",
    });

    const { service: mismatch } = createService(
      {},
      { config: config({ provider: "saml", ssoUrl: "https://idp.example.com/sso", certificate }) },
    );

    await expect(mismatch.startOidc("acme")).rejects.toMatchObject({
      code: "SSO_NOT_CONFIGURED",
    });
  });
});
