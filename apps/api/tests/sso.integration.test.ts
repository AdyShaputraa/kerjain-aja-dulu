import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { inflateRawSync, inflateSync } from "node:zlib";

import { exportJWK, generateKeyPair, SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SignedXml } from "xml-crypto";

import { hashPassword } from "../src/lib/password";
import { totpCode } from "../src/lib/totp";

import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
const suffix = Date.now();
const domain = `sso-${suffix}.test`;
const password = "correct horse battery staple";
const idpCertificate = readFileSync(
  new URL("./fixtures/saml/idp-cert.pem", import.meta.url),
  "utf8",
);
const idpPrivateKey = readFileSync(new URL("./fixtures/saml/idp-key.pem", import.meta.url), "utf8");

interface TokenStore {
  nonce: string;
  claims: Record<string, unknown>;
}

interface MockIdentityProvider {
  baseUrl: string;
  issuer: string;
  tokens: Map<string, TokenStore>;
  samlMetadataUrl: string;
  ssoUrl: string;
  tamper: boolean;
  close(): Promise<void>;
}

async function startIdentityProvider(): Promise<MockIdentityProvider> {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const publicJwk = { ...(await exportJWK(publicKey)), kid: "test-key", use: "sig", alg: "RS256" };
  const tokens = new Map<string, TokenStore>();
  let baseUrl = "";
  let tamper = false;

  const server: Server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (url.pathname === "/oidc/.well-known/openid-configuration") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          issuer: `${baseUrl}/oidc`,
          authorization_endpoint: `${baseUrl}/oidc/authorize`,
          token_endpoint: `${baseUrl}/oidc/token`,
          jwks_uri: `${baseUrl}/oidc/jwks`,
        }),
      );

      return;
    }

    if (url.pathname === "/oidc/jwks") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ keys: [publicJwk] }));

      return;
    }

    if (url.pathname === "/oidc/token" && req.method === "POST") {
      let body = "";

      for await (const chunk of req) {
        body += String(chunk);
      }

      const params = new URLSearchParams(body);
      const code = params.get("code") ?? "";
      const token = tokens.get(code);
      const signingKey = tamper ? (await generateKeyPair("RS256")).privateKey : privateKey;
      const idToken = await new SignJWT({ ...(token?.claims ?? {}), nonce: token?.nonce ?? "" })
        .setProtectedHeader({ alg: "RS256", kid: "test-key" })
        .setIssuer(`${baseUrl}/oidc`)
        .setAudience(params.get("client_id") ?? "client-id")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(signingKey);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          access_token: "access",
          token_type: "Bearer",
          id_token: idToken,
        }),
      );

      return;
    }

    if (url.pathname === "/saml/metadata") {
      const base64 = idpCertificate
        .replace(/-----BEGIN CERTIFICATE-----/g, "")
        .replace(/-----END CERTIFICATE-----/g, "")
        .replace(/\s+/g, "");

      res.writeHead(200, { "Content-Type": "application/xml" });
      res.end(`<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${baseUrl}/saml/metadata">
  <md:IDPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <md:KeyDescriptor use="signing">
      <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
        <ds:X509Data><ds:X509Certificate>${base64}</ds:X509Certificate></ds:X509Data>
      </ds:KeyInfo>
    </md:KeyDescriptor>
    <md:SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="${baseUrl}/saml/sso"/>
  </md:IDPSSODescriptor>
</md:EntityDescriptor>`);

      return;
    }

    if (url.pathname === "/saml/sso") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("sso");

      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("The mock identity provider did not start.");
  }

  baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    issuer: `${baseUrl}/oidc`,
    tokens,
    samlMetadataUrl: `${baseUrl}/saml/metadata`,
    ssoUrl: `${baseUrl}/saml/sso`,
    get tamper() {
      return tamper;
    },
    set tamper(value: boolean) {
      tamper = value;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

function sessionCookies(response: request.Response): {
  cookieHeader: string;
  csrfToken: string;
} {
  const setCookies = (response.headers["set-cookie"] as unknown as string[]) ?? [];
  const refresh = setCookies.find((cookie) => cookie.startsWith("kad_refresh=")) ?? "";
  const csrf = setCookies.find((cookie) => cookie.startsWith("kad_csrf=")) ?? "";
  const cookieHeader = [refresh, csrf]
    .map((cookie) => cookie.split(";")[0] ?? cookie)
    .filter((cookie) => cookie.includes("="))
    .join("; ");
  const csrfToken = decodeURIComponent(csrf.split(";")[0]?.split("=")[1] ?? "");

  return { cookieHeader, csrfToken };
}

function cookiesFrom(response: request.Response): string {
  return ((response.headers["set-cookie"] as unknown as string[]) ?? [])
    .map((cookie) => cookie.split(";")[0] ?? cookie)
    .filter((cookie) => cookie.includes("="))
    .join("; ");
}

function decodeSamlRequest(value: string): string {
  const buffer = Buffer.from(value, "base64");
  let inflated: Buffer;

  try {
    inflated = inflateRawSync(buffer);
  } catch {
    inflated = inflateSync(buffer);
  }

  return inflated.toString("utf8");
}

function xmlAttribute(xml: string, name: string): string {
  return new RegExp(`${name}="([^"]+)"`).exec(xml)?.[1] ?? "";
}

function buildSamlResponse(input: {
  requestId: string;
  acsUrl: string;
  audience: string;
  idpIssuer: string;
  email: string;
  groups: string[];
  assertionId?: string;
}): string {
  const issuedAt = new Date().toISOString();
  const notOnOrAfter = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const assertionId = input.assertionId ?? `_assert-${randomUUID()}`;
  const assertion = `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${assertionId}" Version="2.0" IssueInstant="${issuedAt}">
  <saml:Issuer>${input.idpIssuer}</saml:Issuer>
  <saml:Subject>
    <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${input.email}</saml:NameID>
    <saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer">
      <saml:SubjectConfirmationData NotOnOrAfter="${notOnOrAfter}" Recipient="${input.acsUrl}" InResponseTo="${input.requestId}"/>
    </saml:SubjectConfirmation>
  </saml:Subject>
  <saml:Conditions NotBefore="${issuedAt}" NotOnOrAfter="${notOnOrAfter}">
    <saml:AudienceRestriction><saml:Audience>${input.audience}</saml:Audience></saml:AudienceRestriction>
  </saml:Conditions>
  <saml:AuthnStatement AuthnInstant="${issuedAt}" SessionIndex="_session-${randomUUID()}">
    <saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext>
  </saml:AuthnStatement>
  <saml:AttributeStatement>
    <saml:Attribute Name="email"><saml:AttributeValue>${input.email}</saml:AttributeValue></saml:Attribute>
    <saml:Attribute Name="name"><saml:AttributeValue>SSO User</saml:AttributeValue></saml:Attribute>
    ${input.groups
      .map(
        (group) =>
          `<saml:Attribute Name="groups"><saml:AttributeValue>${group}</saml:AttributeValue></saml:Attribute>`,
      )
      .join("\n    ")}
  </saml:AttributeStatement>
</saml:Assertion>`;
  const signature = new SignedXml({
    privateKey: idpPrivateKey,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/2001/10/xml-exc-c14n#",
  });

  signature.addReference({
    xpath: "/*[local-name(.)='Assertion']",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/2001/10/xml-exc-c14n#",
    ],
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
  });
  signature.computeSignature(assertion, {
    location: { reference: "//*[local-name(.)='Subject']", action: "before" },
  });
  const signedAssertion = signature.getSignedXml();

  return `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_response-${randomUUID()}" Version="2.0" IssueInstant="${issuedAt}" Destination="${input.acsUrl}" InResponseTo="${input.requestId}">
  <saml:Issuer>${input.idpIssuer}</saml:Issuer>
  <samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>
  ${signedAssertion}
</samlp:Response>`;
}

describe.skipIf(!hasDatabase)("single sign-on integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let idp: MockIdentityProvider;
  let organizationId: string;
  let samlOrganizationId: string;
  let ownerId: string;
  let ownerAccessToken: string;
  let ownerTotpSecret: string;

  async function ownerSession(): Promise<{
    accessToken: string;
    cookieHeader: string;
    csrfToken: string;
  }> {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `owner@${domain}`, password });

    expect(response.status).toBe(200);

    return {
      accessToken: response.body.accessToken as string,
      ...sessionCookies(response),
    };
  }

  function authHeaders(accessToken: string, organization = organizationId): Record<string, string> {
    return { Authorization: `Bearer ${accessToken}`, "X-Organization-Id": organization };
  }

  async function configureOidc(accessToken: string): Promise<void> {
    const response = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(accessToken))
      .send({
        provider: "oidc",
        enabled: true,
        issuer: idp.issuer,
        clientId: "client-id",
        clientSecret: "super-secret",
        attributeMapping: { email: "email", name: "name" },
        roleMapping: {
          claim: "groups",
          rules: [
            { value: "admins", role: "admin" },
            { value: "owners", role: "owner" },
          ],
          defaultRole: "viewer",
        },
      });

    expect(response.status).toBe(200);
    expect(response.body.sso.hasClientSecret).toBe(true);
    expect(response.body.sso.clientSecret).toBeUndefined();

    const testResponse = await request(app)
      .post("/api/v1/organizations/current/sso/test")
      .set(authHeaders(accessToken))
      .send({});

    expect(testResponse.status).toBe(200);
    expect(testResponse.body.status).toBe("success");
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
    ]);

    prisma = client;
    idp = await startIdentityProvider();
    app = createApp({ rateLimiters: false });

    const organization = await prisma.organization.create({
      data: {
        name: "SSO integration",
        slug: `sso-integration-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });

    organizationId = organization.id;

    const passwordHash = await hashPassword(password);
    const owner = await prisma.user.create({
      data: { email: `owner@${domain}`, name: "Owner", passwordHash, emailVerifiedAt: new Date() },
    });

    ownerId = owner.id;

    await prisma.membership.create({
      data: { userId: owner.id, organizationId, role: "owner", status: "active" },
    });

    const member = await prisma.user.create({
      data: {
        email: `member@${domain}`,
        name: "Member",
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });

    await prisma.membership.create({
      data: { userId: member.id, organizationId, role: "member", status: "active" },
    });

    const samlOrganization = await prisma.organization.create({
      data: {
        name: "SAML integration",
        slug: `saml-integration-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });

    samlOrganizationId = samlOrganization.id;

    await prisma.membership.create({
      data: {
        userId: owner.id,
        organizationId: samlOrganizationId,
        role: "owner",
        status: "active",
      },
    });

    const session = await ownerSession();
    ownerAccessToken = session.accessToken;

    const enroll = await request(app)
      .post("/api/v1/auth/2fa/enroll")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .set("X-Organization-Id", organizationId);

    expect(enroll.status).toBe(200);
    ownerTotpSecret = enroll.body.enrollment.secret as string;

    const verify = await request(app)
      .post("/api/v1/auth/2fa/verify")
      .set("Authorization", `Bearer ${ownerAccessToken}`)
      .set("X-Organization-Id", organizationId)
      .send({ code: totpCode(ownerTotpSecret) });

    expect(verify.status).toBe(200);

    await configureOidc(ownerAccessToken);
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.auditLog.deleteMany({
      where: { organizationId: { in: [organizationId, samlOrganizationId] } },
    });
    await prisma.ssoConfig.deleteMany({
      where: { organizationId: { in: [organizationId, samlOrganizationId] } },
    });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.organization.deleteMany({
      where: { id: { in: [organizationId, samlOrganizationId] } },
    });
    await prisma.$disconnect();
    await idp?.close();
  });

  it("requires authentication and owner role for SSO settings", async () => {
    const unauthenticated = await request(app).get("/api/v1/organizations/current/sso");
    const member = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `member@${domain}`, password });
    const forbidden = await request(app)
      .get("/api/v1/organizations/current/sso")
      .set(authHeaders(member.body.accessToken as string));

    expect(unauthenticated.status).toBe(401);
    expect(forbidden.status).toBe(403);
  });

  it("redacts the client secret from reads", async () => {
    const response = await request(app)
      .get("/api/v1/organizations/current/sso")
      .set(authHeaders(ownerAccessToken));

    expect(response.status).toBe(200);
    expect(response.body.sso).toMatchObject({
      provider: "oidc",
      enabled: true,
      hasClientSecret: true,
    });
    expect(JSON.stringify(response.body)).not.toContain("super-secret");
  });

  it("rejects invalid SSO input with field details", async () => {
    const response = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(ownerAccessToken))
      .send({ provider: "oidc", roleMapping: { rules: [{ value: "x", role: "superadmin" }] } });

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.body.errors?.[0]?.path).toContain("roleMapping");
  });

  it("rejects enforcement before the configuration passes a test", async () => {
    // The configuration passed a test in beforeAll; changing it resets the result.
    const changed = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(ownerAccessToken))
      .send({ roleMapping: { claim: "groups", rules: [], defaultRole: "viewer" } });

    expect(changed.status).toBe(200);
    expect(changed.body.sso.testStatus).toBeNull();

    const enforce = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(ownerAccessToken))
      .send({ enforced: true, confirmEnforcement: true });

    expect(enforce.status).toBe(400);
    expect(enforce.body.code).toBe("SSO_ENFORCEMENT_NOT_READY");

    const retest = await request(app)
      .post("/api/v1/organizations/current/sso/test")
      .set(authHeaders(ownerAccessToken))
      .send({});

    expect(retest.body.status).toBe("success");

    const restore = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(ownerAccessToken))
      .send({
        roleMapping: {
          claim: "groups",
          rules: [
            { value: "admins", role: "admin" },
            { value: "owners", role: "owner" },
          ],
          defaultRole: "viewer",
        },
      });

    expect(restore.status).toBe(200);

    const finalTest = await request(app)
      .post("/api/v1/organizations/current/sso/test")
      .set(authHeaders(ownerAccessToken))
      .send({});

    expect(finalTest.body.status).toBe("success");
  });

  it("provisions a user through OIDC with role mapping", async () => {
    const start = await request(app).get(
      `/api/v1/auth/sso/oidc/${encodeURIComponent(`sso-integration-${suffix}`)}/start`,
    );
    const location = new URL(start.headers["location"] as string);
    const state = location.searchParams.get("state") ?? "";
    const nonce = location.searchParams.get("nonce") ?? "";
    const code = `code-${randomUUID()}`;

    idp.tokens.set(code, {
      nonce,
      claims: {
        email: `oidc-user@${domain}`,
        email_verified: true,
        name: "OIDC User",
        groups: ["admins"],
      },
    });

    const callback = await request(app)
      .get(
        `/api/v1/auth/sso/oidc/${encodeURIComponent(`sso-integration-${suffix}`)}/callback?state=${encodeURIComponent(state)}&code=${code}`,
      )
      .set("Cookie", cookiesFrom(start));

    expect(callback.status).toBe(302);
    expect(callback.headers["location"]).toBe("http://localhost:3000/auth/callback?status=ok");

    const session = sessionCookies(callback);
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", session.cookieHeader)
      .set("X-CSRF-Token", session.csrfToken);

    expect(refreshed.status).toBe(200);

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refreshed.body.accessToken as string}`);

    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(`oidc-user@${domain}`);
    expect(me.body.memberships[0]).toMatchObject({ role: "admin", status: "active" });

    const provisioned = await prisma.user.findUniqueOrThrow({
      where: { email: `oidc-user@${domain}` },
      include: { memberships: true },
    });

    expect(provisioned.emailVerifiedAt).not.toBeNull();
    expect(provisioned.memberships[0]?.role).toBe("admin");
  });

  it("rejects an invalid identity token signature", async () => {
    const start = await request(app).get(
      `/api/v1/auth/sso/oidc/${encodeURIComponent(`sso-integration-${suffix}`)}/start`,
    );
    const location = new URL(start.headers["location"] as string);
    const state = location.searchParams.get("state") ?? "";
    const nonce = location.searchParams.get("nonce") ?? "";
    const code = `code-${randomUUID()}`;

    idp.tokens.set(code, {
      nonce,
      claims: { email: `tampered@${domain}`, email_verified: true, groups: ["admins"] },
    });
    idp.tamper = true;

    const callback = await request(app)
      .get(
        `/api/v1/auth/sso/oidc/${encodeURIComponent(`sso-integration-${suffix}`)}/callback?state=${encodeURIComponent(state)}&code=${code}`,
      )
      .set("Cookie", cookiesFrom(start));

    idp.tamper = false;

    expect(callback.status).toBe(302);
    expect(callback.headers["location"]).toContain("/login?error=SSO_LOGIN_FAILED");
    expect(cookiesFrom(callback)).not.toContain("kad_refresh=");
    await expect(prisma.user.count({ where: { email: `tampered@${domain}` } })).resolves.toBe(0);
  });

  it("enforces SSO for members and allows owner break-glass with 2FA", async () => {
    const enforce = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(ownerAccessToken))
      .send({ enforced: true, confirmEnforcement: true });

    expect(enforce.status).toBe(200);
    expect(enforce.body.sso.enforced).toBe(true);

    const memberLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `member@${domain}`, password });

    expect(memberLogin.status).toBe(403);
    expect(memberLogin.body.code).toBe("SSO_ENFORCEMENT_ACTIVE");

    const ownerLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `owner@${domain}`, password });

    expect(ownerLogin.status).toBe(202);
    expect(ownerLogin.body.twoFactorRequired).toBe(true);

    const challenge = await request(app)
      .post("/api/v1/auth/2fa/challenge")
      .send({
        challengeToken: ownerLogin.body.challengeToken as string,
        code: totpCode(ownerTotpSecret),
      });

    expect(challenge.status).toBe(200);

    const audit = await prisma.auditLog.findFirst({
      where: { action: "sso.break_glass", actorId: ownerId },
    });

    expect(audit).not.toBeNull();
    expect(audit?.organizationId).toBe(organizationId);
  });

  it("blocks owners without 2FA from break-glass access", async () => {
    await prisma.userTotp.deleteMany({ where: { userId: ownerId } });

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `owner@${domain}`, password });

    expect(login.status).toBe(403);
    expect(login.body.code).toBe("SSO_BREAK_GLASS_2FA_REQUIRED");
  });

  it("configures SAML from metadata, logs in, and rejects replay", async () => {
    const session = { accessToken: ownerAccessToken };
    const saml = await request(app)
      .put("/api/v1/organizations/current/sso")
      .set(authHeaders(session.accessToken, samlOrganizationId))
      .send({
        provider: "saml",
        enabled: true,
        metadataUrl: idp.samlMetadataUrl,
        attributeMapping: { email: "email", name: "name" },
        roleMapping: {
          claim: "groups",
          rules: [{ value: "admins", role: "admin" }],
          defaultRole: "member",
        },
      });

    expect(saml.status).toBe(200);

    const tested = await request(app)
      .post("/api/v1/organizations/current/sso/test")
      .set(authHeaders(session.accessToken, samlOrganizationId))
      .send({});

    expect(tested.status).toBe(200);
    expect(tested.body.status).toBe("success");

    const start = await request(app).get(
      `/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/start`,
    );

    expect(start.status).toBe(302);

    const ssoLocation = new URL(start.headers["location"] as string);

    expect(ssoLocation.origin + ssoLocation.pathname).toBe(idp.ssoUrl);

    const samlRequest = decodeSamlRequest(ssoLocation.searchParams.get("SAMLRequest") ?? "");
    const requestId = xmlAttribute(samlRequest, "ID");
    const relayState = ssoLocation.searchParams.get("RelayState") ?? "";
    const metadata = await request(app).get(
      `/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/metadata`,
    );

    expect(metadata.status).toBe(200);
    expect(metadata.text).toContain("EntityDescriptor");
    expect(metadata.text).toContain(
      `/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/acs`,
    );

    const acsUrl = `http://localhost:4000/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/acs`;
    const spIssuer = `http://localhost:4000/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/metadata`;
    const responseXml = buildSamlResponse({
      requestId,
      acsUrl,
      audience: spIssuer,
      idpIssuer: idp.samlMetadataUrl,
      email: `saml-user@${domain}`,
      groups: ["admins"],
    });

    const acs = await request(app)
      .post(`/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/acs`)
      .set("Cookie", cookiesFrom(start))
      .type("form")
      .send({ SAMLResponse: Buffer.from(responseXml).toString("base64"), RelayState: relayState });

    expect(acs.status).toBe(302);
    expect(acs.headers["location"]).toBe("http://localhost:3000/auth/callback?status=ok");

    const acsSession = sessionCookies(acs);
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", acsSession.cookieHeader)
      .set("X-CSRF-Token", acsSession.csrfToken);

    expect(refreshed.status).toBe(200);

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refreshed.body.accessToken as string}`);

    expect(me.body.user.email).toBe(`saml-user@${domain}`);
    expect(me.body.memberships[0]).toMatchObject({ role: "admin" });

    const replay = await request(app)
      .post(`/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/acs`)
      .set("Cookie", cookiesFrom(start))
      .type("form")
      .send({ SAMLResponse: Buffer.from(responseXml).toString("base64"), RelayState: relayState });

    expect(replay.status).toBe(302);
    expect(replay.headers["location"]).toContain("/login?error=SSO_LOGIN_FAILED");
  });

  it("completes SAML from RelayState when the flow cookie is absent", async () => {
    const start = await request(app).get(
      `/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/start`,
    );
    const ssoLocation = new URL(start.headers["location"] as string);
    const samlRequest = decodeSamlRequest(ssoLocation.searchParams.get("SAMLRequest") ?? "");
    const requestId = xmlAttribute(samlRequest, "ID");
    const relayState = ssoLocation.searchParams.get("RelayState") ?? "";
    const slug = encodeURIComponent(`saml-integration-${suffix}`);
    const email = `saml-cookie-less@${domain}`;
    const responseXml = buildSamlResponse({
      requestId,
      acsUrl: `http://localhost:4000/api/v1/auth/sso/saml/${slug}/acs`,
      audience: `http://localhost:4000/api/v1/auth/sso/saml/${slug}/metadata`,
      idpIssuer: idp.samlMetadataUrl,
      email,
      groups: ["admins"],
    });

    const acs = await request(app)
      .post(`/api/v1/auth/sso/saml/${slug}/acs`)
      .type("form")
      .send({ SAMLResponse: Buffer.from(responseXml).toString("base64"), RelayState: relayState });

    expect(acs.status).toBe(302);
    expect(acs.headers["location"]).toBe("http://localhost:3000/auth/callback?status=ok");

    const provisioned = await prisma.user.findUniqueOrThrow({ where: { email } });

    expect(provisioned.emailVerifiedAt).not.toBeNull();
  });

  it("rejects a SAML assertion whose signed content was modified", async () => {
    const start = await request(app).get(
      `/api/v1/auth/sso/saml/${encodeURIComponent(`saml-integration-${suffix}`)}/start`,
    );
    const ssoLocation = new URL(start.headers["location"] as string);
    const samlRequest = decodeSamlRequest(ssoLocation.searchParams.get("SAMLRequest") ?? "");
    const requestId = xmlAttribute(samlRequest, "ID");
    const relayState = ssoLocation.searchParams.get("RelayState") ?? "";
    const slug = encodeURIComponent(`saml-integration-${suffix}`);
    const responseXml = buildSamlResponse({
      requestId,
      acsUrl: `http://localhost:4000/api/v1/auth/sso/saml/${slug}/acs`,
      audience: `http://localhost:4000/api/v1/auth/sso/saml/${slug}/metadata`,
      idpIssuer: idp.samlMetadataUrl,
      email: `saml-original@${domain}`,
      groups: ["admins"],
    }).replace(`saml-original@${domain}`, `saml-evil@${domain}`);

    const acs = await request(app)
      .post(`/api/v1/auth/sso/saml/${slug}/acs`)
      .set("Cookie", cookiesFrom(start))
      .type("form")
      .send({ SAMLResponse: Buffer.from(responseXml).toString("base64"), RelayState: relayState });

    expect(acs.status).toBe(302);
    expect(acs.headers["location"]).toContain("/login?error=SSO_LOGIN_FAILED");
    await expect(prisma.user.count({ where: { email: `saml-evil@${domain}` } })).resolves.toBe(0);
  });
});
