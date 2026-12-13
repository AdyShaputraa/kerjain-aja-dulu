import { describe, expect, it } from "vitest";

import { createSecretBox } from "../src/lib/secret-box";
import {
  base32Decode,
  base32Encode,
  formatRecoveryCode,
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  totpCode,
  totpQrDataUrl,
  totpUri,
  verifyTotp,
} from "../src/lib/totp";

const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("base32 and TOTP", () => {
  it("round-trips base32", () => {
    const buffer = Buffer.from("Kerjain Aja Dulu");

    expect(base32Decode(base32Encode(buffer)).toString()).toBe("Kerjain Aja Dulu");
    expect(base32Decode("JBSWY3DP").toString()).toBe("Hello");
  });

  it("rejects invalid base32 characters", () => {
    expect(() => base32Decode("!!!!")).toThrow("base32");
  });

  it("matches RFC 6238 SHA-1 vectors", () => {
    expect(totpCode(RFC_SECRET, 59_000, { digits: 8 })).toBe("94287082");
    expect(totpCode(RFC_SECRET, 1_111_111_109_000, { digits: 8 })).toBe("07081804");
    expect(totpCode(RFC_SECRET, 1_111_111_111_000, { digits: 8 })).toBe("14050471");
  });

  it("accepts the current code and the adjacent window only", () => {
    const at = new Date("2026-01-01T00:00:00.000Z");
    const current = totpCode(RFC_SECRET, at);
    const previous = totpCode(RFC_SECRET, at.getTime() - 30_000);
    const tooOld = totpCode(RFC_SECRET, at.getTime() - 120_000);

    expect(verifyTotp(RFC_SECRET, current, { at })).toBe(true);
    expect(verifyTotp(RFC_SECRET, previous, { at })).toBe(true);
    expect(verifyTotp(RFC_SECRET, tooOld, { at })).toBe(false);
    expect(verifyTotp(RFC_SECRET, "abcdef", { at })).toBe(false);
    expect(verifyTotp(RFC_SECRET, "12345", { at })).toBe(false);
  });

  it("generates a base32 secret and otpauth URI", () => {
    const secret = generateTotpSecret();

    expect(base32Decode(secret).length).toBe(20);

    const uri = totpUri({ secret, accountName: "user@example.com", issuer: "KAD" });

    expect(uri).toContain("otpauth://totp/");
    expect(uri).toContain(`secret=${secret}`);
    expect(uri).toContain("issuer=KAD");
  });

  it("renders a QR data URL and formats recovery codes", async () => {
    const qr = await totpQrDataUrl("otpauth://totp/example");

    expect(qr).toMatch(/^data:image\/png;base64,/);

    const codes = generateRecoveryCodes(3);

    expect(codes).toHaveLength(3);
    expect(codes[0]).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}$/);
    expect(formatRecoveryCode("ABCDEFGH")).toBe("ABCD-EFGH");
    expect(normalizeRecoveryCode("abcd-efgh")).toBe("ABCDEFGH");
  });
});

describe("secret box", () => {
  it("encrypts and decrypts with authenticated encryption", () => {
    const box = createSecretBox("test-key-material");
    const payload = box.encrypt("JBSWY3DPEHPK3PXP");

    expect(payload).not.toContain("JBSWY3DPEHPK3PXP");
    expect(box.decrypt(payload)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("rejects tampered or unsupported payloads", () => {
    const box = createSecretBox("test-key-material");
    const payload = box.encrypt("secret");
    const [version, iv, tag, encrypted] = payload.split(".");

    expect(() => box.decrypt(["v2", iv, tag, encrypted].join("."))).toThrow("unsupported");
    expect(() =>
      box.decrypt([version, iv, tag, `${encrypted?.slice(0, -2)}AA`].join(".")),
    ).toThrow();
  });
});
