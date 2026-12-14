import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { decodeFlow, encodeFlow } from "../src/modules/sso/sso.flow";
import {
  parseSamlMetadata,
  toPemCertificates,
  validateCertificates,
} from "../src/modules/sso/sso.saml";

const certificate = readFileSync(new URL("./fixtures/saml/idp-cert.pem", import.meta.url), "utf8");
const base64Certificate = certificate
  .replace(/-----BEGIN CERTIFICATE-----/g, "")
  .replace(/-----END CERTIFICATE-----/g, "")
  .replace(/\s+/g, "");

function metadataXml(certificateValue: string, prefix = "md"): string {
  const tag = prefix.length > 0 ? `${prefix}:` : "";
  const namespace =
    prefix.length > 0 ? `xmlns:${prefix}="urn:oasis:names:tc:SAML:2.0:metadata"` : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<${tag}EntityDescriptor ${namespace} entityID="https://idp.example.com/metadata">
  <${tag}IDPSSODescriptor WantAuthnRequestsSigned="false" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <${tag}KeyDescriptor use="signing">
      <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
        <ds:X509Data>
          <ds:X509Certificate>${certificateValue}</ds:X509Certificate>
        </ds:X509Data>
      </ds:KeyInfo>
    </${tag}KeyDescriptor>
    <${tag}SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="https://idp.example.com/sso-post"/>
    <${tag}SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.example.com/sso"/>
  </${tag}IDPSSODescriptor>
</${tag}EntityDescriptor>`;
}

describe("SAML parsing", () => {
  it("extracts the redirect binding endpoint and signing certificate", () => {
    const metadata = parseSamlMetadata(metadataXml(base64Certificate));

    expect(metadata.entityId).toBe("https://idp.example.com/metadata");
    expect(metadata.ssoUrl).toBe("https://idp.example.com/sso");
    expect(metadata.certificates[0]).toContain("-----BEGIN CERTIFICATE-----");
  });

  it("supports metadata without a namespace prefix", () => {
    const metadata = parseSamlMetadata(metadataXml(base64Certificate, ""));

    expect(metadata.ssoUrl).toBe("https://idp.example.com/sso");
  });

  it("rejects metadata without an SSO endpoint or certificate", () => {
    expect(() => parseSamlMetadata("<EntityDescriptor entityID='x'></EntityDescriptor>")).toThrow(
      "SingleSignOnService",
    );
    expect(() =>
      parseSamlMetadata(`<EntityDescriptor entityID="x">
        <IDPSSODescriptor>
          <SingleSignOnService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect" Location="https://idp.example.com/sso"/>
        </IDPSSODescriptor>
      </EntityDescriptor>`),
    ).toThrow("signing certificate");
  });

  it("rejects malformed XML", () => {
    expect(() => parseSamlMetadata("<not-xml")).toThrow();
  });

  it("normalizes base64 certificates and rejects garbage", () => {
    const pem = toPemCertificates(base64Certificate);

    expect(pem[0]).toContain("-----BEGIN CERTIFICATE-----");
    expect(validateCertificates(pem[0] as string)).toHaveLength(1);
    expect(() => validateCertificates("not-a-certificate")).toThrow();
  });

  it("signs and verifies the SSO flow cookie", () => {
    const flow = {
      organizationSlug: "acme",
      provider: "oidc" as const,
      state: "state",
      nonce: "nonce",
      verifier: "verifier",
      redirectUri: "https://api.example.com/callback",
      issuedAt: 1_000,
    };
    const encoded = encodeFlow(flow, "secret");

    expect(decodeFlow(encoded, "secret", 1_500)).toEqual(flow);
    expect(decodeFlow(encoded, "other-secret", 1_500)).toBeNull();
    expect(decodeFlow(`${encoded}x`, "secret", 1_500)).toBeNull();
    expect(decodeFlow(encoded, "secret", 1_000 + 10 * 60 * 1000 + 1)).toBeNull();
    expect(decodeFlow("", "secret", 1_500)).toBeNull();
  });
});
