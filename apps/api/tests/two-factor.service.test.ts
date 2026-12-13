import { describe, expect, it, vi } from "vitest";

import { hashPassword } from "../src/lib/password";
import { createSecretBox } from "../src/lib/secret-box";
import { hashToken } from "../src/lib/tokens";
import { totpCode } from "../src/lib/totp";
import { createTwoFactorService } from "../src/modules/two-factor/two-factor.service";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";
import type {
  TotpRecord,
  TwoFactorChallengeRecord,
  TwoFactorServiceRepository,
} from "../src/modules/two-factor/two-factor.repository";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const userId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-01-01T00:00:00.000Z");
const box = createSecretBox("two-factor-test-key");

function context(): AuthContext {
  return {
    userId,
    membershipId: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role: "member",
    tenant,
  };
}

function createRepository(
  overrides: Partial<TwoFactorServiceRepository> = {},
  initial: { totp?: TotpRecord | null; challenge?: TwoFactorChallengeRecord | null } = {},
) {
  let totp = initial.totp ?? null;
  let challenge = initial.challenge ?? null;

  const repository: TwoFactorServiceRepository = {
    findTotp: vi.fn(async () => totp),
    upsertPendingTotp: vi.fn(async (id, secretEncrypted) => {
      totp = {
        id: "totp-1",
        userId: id,
        secretEncrypted,
        enabledAt: null,
        recoveryCodesHash: [],
        lastUsedAt: null,
      };

      return totp;
    }),
    enableTotp: vi.fn(async (_id, hashes, at) => {
      totp = { ...(totp as TotpRecord), recoveryCodesHash: hashes, enabledAt: at, lastUsedAt: at };

      return totp;
    }),
    updateRecoveryCodes: vi.fn(async (_id, hashes, at) => {
      totp = { ...(totp as TotpRecord), recoveryCodesHash: hashes, lastUsedAt: at };

      return totp;
    }),
    deleteTotp: vi.fn(async () => {
      totp = null;
    }),
    consumeRecoveryCode: vi.fn(async (_id, codeHash) => {
      if (!totp?.recoveryCodesHash.includes(codeHash)) {
        return false;
      }

      totp = {
        ...totp,
        recoveryCodesHash: totp.recoveryCodesHash.filter((hash) => hash !== codeHash),
      };

      return true;
    }),
    touchTotp: vi.fn(async (_id, at) => {
      if (totp) {
        totp = { ...totp, lastUsedAt: at };
      }
    }),
    createChallenge: vi.fn(async (input) => {
      challenge = {
        id: "challenge-1",
        userId: input.userId,
        attempts: 0,
        expiresAt: input.expiresAt,
        consumedAt: null,
      };
    }),
    findChallenge: vi.fn(async () => challenge),
    incrementChallengeAttempts: vi.fn(async () => {
      challenge = {
        ...(challenge as TwoFactorChallengeRecord),
        attempts: (challenge?.attempts ?? 0) + 1,
      };

      return challenge.attempts;
    }),
    consumeChallenge: vi.fn(async (_id, at) => {
      if (
        !challenge ||
        challenge.consumedAt !== null ||
        challenge.expiresAt.getTime() <= at.getTime()
      ) {
        return false;
      }

      challenge = { ...challenge, consumedAt: at };

      return true;
    }),
    findUser: vi.fn(async () => ({
      id: userId,
      email: "member@example.com",
      name: "Member",
      passwordHash: await hashPassword("correct horse battery staple"),
      deletedAt: null,
      emailVerifiedAt: now,
      memberships: [{ organizationId: tenant.organizationId, role: "member" as const }],
    })),
    findFirstOrganization: vi.fn(async () => tenant.organizationId),
    ...overrides,
  };

  return {
    repository,
    state: {
      get totp() {
        return totp;
      },
      get challenge() {
        return challenge;
      },
      set totp(value: TotpRecord | null) {
        totp = value;
      },
      set challenge(value: TwoFactorChallengeRecord | null) {
        challenge = value;
      },
    },
  };
}

function enabledTotp(secret: string, recoveryCodesHash: string[] = []): TotpRecord {
  return {
    id: "totp-1",
    userId,
    secretEncrypted: box.encrypt(secret),
    enabledAt: now,
    recoveryCodesHash,
    lastUsedAt: now,
  };
}

function setup(
  initial: { totp?: TotpRecord | null; challenge?: TwoFactorChallengeRecord | null } = {},
  overrides: Partial<TwoFactorServiceRepository> = {},
) {
  const { repository, state } = createRepository(overrides, initial);
  const events: DomainEventPublisher = { publish: vi.fn() };
  const audit = { record: vi.fn(async () => undefined) };
  const service = createTwoFactorService({
    repository,
    secretBox: box,
    events,
    audit,
    now: () => now,
  });

  return { service, repository, state, events, audit };
}

describe("two-factor service", () => {
  it("enrolls a new TOTP secret once and rejects an enabled account", async () => {
    const { service, repository, state } = setup();

    const enrollment = await service.enroll(context());

    expect(enrollment.secret).toHaveLength(32);
    expect(enrollment.otpauthUri).toContain("otpauth://totp/");
    expect(enrollment.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(state.totp?.secretEncrypted).not.toBe(enrollment.secret);
    expect(box.decrypt(state.totp?.secretEncrypted ?? "")).toBe(enrollment.secret);

    const enabled = setup({ totp: enabledTotp(enrollment.secret) });
    await expect(enabled.service.enroll(context())).rejects.toMatchObject({
      status: 409,
      code: "TWO_FACTOR_ALREADY_ENABLED",
    });
    expect(repository.upsertPendingTotp).toHaveBeenCalled();
  });

  it("verifies an enrollment code and returns recovery codes once", async () => {
    const { service, repository, state, events, audit } = setup();
    const enrollment = await service.enroll(context());
    const codes = await service.verify(context(), {
      code: totpCode(enrollment.secret, now),
    });

    expect(codes).toHaveLength(10);
    expect(state.totp?.enabledAt).toEqual(now);
    expect(state.totp?.recoveryCodesHash).toHaveLength(10);
    expect(repository.enableTotp).toHaveBeenCalled();
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "auth.2fa.enabled" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.2fa.enabled" }),
    );
  });

  it("rejects verification without enrollment, with a bad code, or when already enabled", async () => {
    const missing = setup();
    await expect(missing.service.verify(context(), { code: "123456" })).rejects.toMatchObject({
      status: 400,
      code: "TWO_FACTOR_ENROLLMENT_MISSING",
    });

    const { service } = setup();
    const enrollment = await service.enroll(context());
    await expect(service.verify(context(), { code: "000000" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_TWO_FACTOR_CODE",
    });

    const enabled = setup({ totp: enabledTotp(enrollment.secret) });
    await expect(
      enabled.service.verify(context(), { code: totpCode(enrollment.secret, now) }),
    ).rejects.toMatchObject({ status: 409, code: "TWO_FACTOR_ALREADY_ENABLED" });
  });

  it("disables with a valid code or password and rejects invalid confirmations", async () => {
    const secret = await setup().service.enroll(context());
    const code = totpCode(secret.secret, now);
    const withCode = setup({ totp: enabledTotp(secret.secret) });

    await expect(withCode.service.disable(context(), { code })).resolves.toBeUndefined();
    expect(withCode.repository.deleteTotp).toHaveBeenCalled();
    expect(withCode.events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "auth.2fa.disabled" }),
    );

    const withPassword = setup({ totp: enabledTotp(secret.secret) });
    await expect(
      withPassword.service.disable(context(), { password: "correct horse battery staple" }),
    ).resolves.toBeUndefined();

    const invalid = setup({ totp: enabledTotp(secret.secret) });
    await expect(invalid.service.disable(context(), { password: "wrong" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_TWO_FACTOR_CONFIRMATION",
    });

    const notEnabled = setup();
    await expect(
      notEnabled.service.disable(context(), { password: "correct horse battery staple" }),
    ).rejects.toMatchObject({ status: 404, code: "TWO_FACTOR_NOT_ENABLED" });
  });

  it("regenerates recovery codes only with a valid code", async () => {
    const enrollment = await setup().service.enroll(context());
    const { service, state } = setup({ totp: enabledTotp(enrollment.secret, [hashToken("OLD")]) });

    const codes = await service.regenerateRecoveryCodes(context(), {
      code: totpCode(enrollment.secret, now),
    });

    expect(codes).toHaveLength(10);
    expect(state.totp?.recoveryCodesHash).toHaveLength(10);
    expect(state.totp?.recoveryCodesHash).not.toContain(hashToken("OLD"));

    await expect(
      service.regenerateRecoveryCodes(context(), { code: "000000" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("reports status and enabled state", async () => {
    const disabled = setup();
    await expect(disabled.service.status(userId)).resolves.toEqual({
      enabled: false,
      enabledAt: null,
      recoveryCodesRemaining: 0,
    });
    await expect(disabled.service.isEnabled(userId)).resolves.toBe(false);

    const enabled = setup({ totp: enabledTotp("JBSWY3DPEHPK3PXP", ["a", "b"]) });
    await expect(enabled.service.status(userId)).resolves.toEqual({
      enabled: true,
      enabledAt: now.toISOString(),
      recoveryCodesRemaining: 2,
    });
    await expect(enabled.service.isEnabled(userId)).resolves.toBe(true);
  });

  it("creates and verifies a TOTP challenge", async () => {
    const enrollment = await setup().service.enroll(context());
    const { service, repository, state } = setup({ totp: enabledTotp(enrollment.secret) });
    const challenge = await service.createChallenge(userId);

    expect(challenge.challengeToken.length).toBeGreaterThan(20);
    expect(state.challenge?.expiresAt.getTime()).toBe(now.getTime() + 5 * 60 * 1000);
    expect(repository.createChallenge).toHaveBeenCalledWith(
      expect.objectContaining({ userId, tokenHash: hashToken(challenge.challengeToken) }),
    );

    await expect(
      service.verifyChallenge({
        challengeToken: challenge.challengeToken,
        code: totpCode(enrollment.secret, now),
      }),
    ).resolves.toEqual({ userId, method: "totp" });
    expect(state.challenge?.consumedAt).toEqual(now);
    expect(repository.touchTotp).toHaveBeenCalled();
  });

  it("accepts a single-use recovery code during a challenge", async () => {
    const recoveryCode = "ABCD-EFGH";
    const { service, repository } = setup({
      totp: enabledTotp("JBSWY3DPEHPK3PXP", [hashToken("ABCDEFGH")]),
      challenge: {
        id: "challenge-1",
        userId,
        attempts: 0,
        expiresAt: new Date(now.getTime() + 60_000),
        consumedAt: null,
      },
    });

    await expect(
      service.verifyChallenge({
        challengeToken: "token",
        recoveryCode,
      }),
    ).resolves.toEqual({ userId, method: "recovery_code" });
    expect(repository.consumeRecoveryCode).toHaveBeenCalledWith(userId, hashToken("ABCDEFGH"), now);
  });

  it("rejects invalid, expired, consumed, locked, and failed challenges", async () => {
    const enrollment = await setup().service.enroll(context());
    const validTotp = enabledTotp(enrollment.secret);
    const baseChallenge: TwoFactorChallengeRecord = {
      id: "challenge-1",
      userId,
      attempts: 0,
      expiresAt: new Date(now.getTime() + 60_000),
      consumedAt: null,
    };

    const missing = setup();
    await expect(
      missing.service.verifyChallenge({ challengeToken: "token", code: "123456" }),
    ).rejects.toMatchObject({ status: 401, code: "TWO_FACTOR_CHALLENGE_INVALID" });

    const expired = setup({
      totp: validTotp,
      challenge: { ...baseChallenge, expiresAt: new Date(now.getTime() - 1) },
    });
    await expect(
      expired.service.verifyChallenge({ challengeToken: "token", code: "123456" }),
    ).rejects.toMatchObject({ status: 401, code: "TWO_FACTOR_CHALLENGE_INVALID" });

    const consumed = setup({
      totp: validTotp,
      challenge: { ...baseChallenge, consumedAt: now },
    });
    await expect(
      consumed.service.verifyChallenge({ challengeToken: "token", code: "123456" }),
    ).rejects.toMatchObject({ status: 401, code: "TWO_FACTOR_CHALLENGE_INVALID" });

    const locked = setup({
      totp: validTotp,
      challenge: { ...baseChallenge, attempts: 5 },
    });
    await expect(
      locked.service.verifyChallenge({ challengeToken: "token", code: "123456" }),
    ).rejects.toMatchObject({ status: 429, code: "TWO_FACTOR_RATE_LIMITED" });
  });

  it("increments failed attempts and locks after the fifth failure", async () => {
    const enrollment = await setup().service.enroll(context());
    const { service, state } = setup({
      totp: enabledTotp(enrollment.secret),
      challenge: {
        id: "challenge-1",
        userId,
        attempts: 0,
        expiresAt: new Date(now.getTime() + 60_000),
        consumedAt: null,
      },
    });

    await expect(
      service.verifyChallenge({ challengeToken: "token", code: "000000" }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_TWO_FACTOR_CODE" });
    expect(state.challenge?.attempts).toBe(1);

    state.challenge = { ...(state.challenge as TwoFactorChallengeRecord), attempts: 4 };
    await expect(
      service.verifyChallenge({ challengeToken: "token", code: "000000" }),
    ).rejects.toMatchObject({ status: 429, code: "TWO_FACTOR_RATE_LIMITED" });
  });

  it("rejects invalid recovery codes and a consumed challenge race", async () => {
    const invalidRecovery = setup({
      totp: enabledTotp("JBSWY3DPEHPK3PXP", [hashToken("ABCDEFGH")]),
      challenge: {
        id: "challenge-1",
        userId,
        attempts: 0,
        expiresAt: new Date(now.getTime() + 60_000),
        consumedAt: null,
      },
    });

    await expect(
      invalidRecovery.service.verifyChallenge({
        challengeToken: "token",
        recoveryCode: "ZZZZ-ZZZZ",
      }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_TWO_FACTOR_CODE" });

    const enrollment = await setup().service.enroll(context());
    const raced = setup(
      {
        totp: enabledTotp(enrollment.secret),
        challenge: {
          id: "challenge-1",
          userId,
          attempts: 0,
          expiresAt: new Date(now.getTime() + 60_000),
          consumedAt: null,
        },
      },
      { consumeChallenge: vi.fn(async () => false) },
    );

    await expect(
      raced.service.verifyChallenge({
        challengeToken: "token",
        code: totpCode(enrollment.secret, now),
      }),
    ).rejects.toMatchObject({ status: 401, code: "TWO_FACTOR_CHALLENGE_INVALID" });
  });

  it("treats undecryptable secrets as invalid codes", async () => {
    const { service } = setup({
      totp: {
        id: "totp-1",
        userId,
        secretEncrypted: "v1.invalid.invalid.invalid",
        enabledAt: now,
        recoveryCodesHash: [],
        lastUsedAt: null,
      },
      challenge: {
        id: "challenge-1",
        userId,
        attempts: 0,
        expiresAt: new Date(now.getTime() + 60_000),
        consumedAt: null,
      },
    });

    await expect(
      service.verifyChallenge({ challengeToken: "token", code: "123456" }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_TWO_FACTOR_CODE" });
  });
});
