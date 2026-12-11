import { describe, expect, it } from "vitest";

import {
  assertPasswordPolicy,
  hashPassword,
  verifyPassword,
} from "../src/modules/auth/password.service";

const PASSWORD = "correct horse battery staple";

describe("password service", () => {
  it("hashes passwords with argon2id", async () => {
    const hash = await hashPassword(PASSWORD);

    expect(hash.startsWith("$argon2id$")).toBe(true);
  });

  it("produces different hashes for the same password", async () => {
    const first = await hashPassword(PASSWORD);
    const second = await hashPassword(PASSWORD);

    expect(first).not.toBe(second);
  });

  it("verifies the correct password", async () => {
    const hash = await hashPassword(PASSWORD);

    await expect(verifyPassword(hash, PASSWORD)).resolves.toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await hashPassword(PASSWORD);

    await expect(verifyPassword(hash, "wrong password")).resolves.toBe(false);
  });

  it("rejects passwords outside the policy length", () => {
    expect(() => assertPasswordPolicy("short")).toThrow(/between 12 and 128/);
    expect(() => assertPasswordPolicy("a".repeat(129))).toThrow(/between 12 and 128/);
  });

  it("accepts passwords inside the policy length", () => {
    expect(() => assertPasswordPolicy(PASSWORD)).not.toThrow();
  });
});
