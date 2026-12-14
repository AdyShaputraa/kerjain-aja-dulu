import { describe, expect, it } from "vitest";

import { assertSafeRemoteUrl } from "../src/modules/sso/sso.url";

describe("SSO remote URL validation", () => {
  it("accepts a public HTTPS URL", () => {
    expect(assertSafeRemoteUrl("https://idp.example.com/metadata").hostname).toBe(
      "idp.example.com",
    );
  });

  it("rejects plain HTTP in production", () => {
    expect(() => assertSafeRemoteUrl("http://idp.example.com/metadata")).toThrow(
      "Use an https URL",
    );
  });

  it("allows HTTP and private hosts for local development", () => {
    expect(assertSafeRemoteUrl("http://127.0.0.1:8080/sso", { allowHttp: true }).hostname).toBe(
      "127.0.0.1",
    );
  });

  it("rejects credentials and private hosts in production", () => {
    expect(() => assertSafeRemoteUrl("https://user:secret@idp.example.com/metadata")).toThrow(
      "credentials",
    );
    expect(() => assertSafeRemoteUrl("https://localhost/metadata")).toThrow("public host");
    expect(() => assertSafeRemoteUrl("https://10.1.2.3/metadata")).toThrow("public host");
    expect(() => assertSafeRemoteUrl("https://192.168.1.10/metadata")).toThrow("public host");
    expect(() => assertSafeRemoteUrl("https://[::1]/metadata")).toThrow("public host");
  });

  it("rejects malformed and unsupported URLs", () => {
    expect(() => assertSafeRemoteUrl("not-a-url")).toThrow("valid URL");
    expect(() => assertSafeRemoteUrl("ftp://idp.example.com/metadata")).toThrow("Use an https URL");
  });
});
