import { describe, expect, it } from "vitest";

import { buildSecurityHeaders } from "@/lib/security-headers";

function headerMap(headers: ReturnType<typeof buildSecurityHeaders>) {
  return new Map(headers.map((header) => [header.key, header.value]));
}

describe("security headers", () => {
  it("sets baseline headers and a CSP for production", () => {
    const headers = headerMap(
      buildSecurityHeaders({
        apiUrl: "https://api.example.com",
        s3Url: "https://files.example.com",
        production: true,
      }),
    );
    const csp = headers.get("Content-Security-Policy") ?? "";

    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    expect(headers.get("Strict-Transport-Security")).toContain("max-age=31536000");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("https://api.example.com");
    expect(csp).toContain("wss://api.example.com");
    expect(csp).toContain("https://files.example.com");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("allows the dev overlay without sending HSTS", () => {
    const headers = headerMap(
      buildSecurityHeaders({ apiUrl: "http://localhost:4000", production: false }),
    );
    const csp = headers.get("Content-Security-Policy") ?? "";

    expect(headers.has("Strict-Transport-Security")).toBe(false);
    expect(csp).toContain("ws://localhost:4000");
    expect(csp).toContain("'unsafe-eval'");
  });
});
