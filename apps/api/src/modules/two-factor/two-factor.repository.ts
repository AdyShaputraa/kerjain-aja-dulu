import { prisma } from "../../lib/prisma.js";

import type { MembershipRole } from "@prisma/client";

export interface TotpRecord {
  id: string;
  userId: string;
  secretEncrypted: string;
  enabledAt: Date | null;
  recoveryCodesHash: string[];
  lastUsedAt: Date | null;
}

export interface TwoFactorChallengeRecord {
  id: string;
  userId: string;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface TwoFactorUserRecord {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string | null;
  deletedAt: Date | null;
  emailVerifiedAt: Date | null;
  memberships: { organizationId: string; role: MembershipRole }[];
}

export interface TwoFactorServiceRepository {
  findTotp(userId: string): Promise<TotpRecord | null>;
  upsertPendingTotp(userId: string, secretEncrypted: string): Promise<TotpRecord>;
  enableTotp(userId: string, recoveryCodesHash: string[], now: Date): Promise<TotpRecord>;
  updateRecoveryCodes(userId: string, recoveryCodesHash: string[], now: Date): Promise<TotpRecord>;
  deleteTotp(userId: string): Promise<void>;
  consumeRecoveryCode(userId: string, codeHash: string, now: Date): Promise<boolean>;
  touchTotp(userId: string, now: Date): Promise<void>;
  createChallenge(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void>;
  findChallenge(tokenHash: string): Promise<TwoFactorChallengeRecord | null>;
  incrementChallengeAttempts(id: string): Promise<number>;
  consumeChallenge(id: string, now: Date): Promise<boolean>;
  findUser(userId: string): Promise<TwoFactorUserRecord | null>;
  findFirstOrganization(userId: string): Promise<string | null>;
}

const totpSelect = {
  id: true,
  userId: true,
  secretEncrypted: true,
  enabledAt: true,
  recoveryCodesHash: true,
  lastUsedAt: true,
} as const;

export const twoFactorServiceRepository: TwoFactorServiceRepository = {
  findTotp(userId) {
    return prisma.userTotp.findUnique({
      where: { userId },
      select: totpSelect,
    });
  },

  upsertPendingTotp(userId, secretEncrypted) {
    return prisma.userTotp.upsert({
      where: { userId },
      create: { userId, secretEncrypted },
      update: { secretEncrypted, enabledAt: null, recoveryCodesHash: [] },
      select: totpSelect,
    });
  },

  enableTotp(userId, recoveryCodesHash, now) {
    return prisma.userTotp.update({
      where: { userId },
      data: { recoveryCodesHash, enabledAt: now, lastUsedAt: now },
      select: totpSelect,
    });
  },

  updateRecoveryCodes(userId, recoveryCodesHash, now) {
    return prisma.userTotp.update({
      where: { userId },
      data: { recoveryCodesHash, lastUsedAt: now },
      select: totpSelect,
    });
  },

  async deleteTotp(userId) {
    await prisma.userTotp.deleteMany({ where: { userId } });
  },

  async consumeRecoveryCode(userId, codeHash, now) {
    return prisma.$transaction(async (tx) => {
      const totp = await tx.userTotp.findUnique({
        where: { userId },
        select: { recoveryCodesHash: true },
      });

      if (!totp || !totp.recoveryCodesHash.includes(codeHash)) {
        return false;
      }

      const next = totp.recoveryCodesHash.filter((hash) => hash !== codeHash);
      const result = await tx.userTotp.updateMany({
        where: { userId, recoveryCodesHash: { has: codeHash } },
        data: { recoveryCodesHash: next, lastUsedAt: now },
      });

      return result.count === 1;
    });
  },

  async touchTotp(userId, now) {
    await prisma.userTotp.updateMany({
      where: { userId },
      data: { lastUsedAt: now },
    });
  },

  async createChallenge(input) {
    await prisma.$transaction(async (tx) => {
      await tx.twoFactorChallenge.updateMany({
        where: { userId: input.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.twoFactorChallenge.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      });
    });
  },

  findChallenge(tokenHash) {
    return prisma.twoFactorChallenge.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        attempts: true,
        expiresAt: true,
        consumedAt: true,
      },
    });
  },

  async incrementChallengeAttempts(id) {
    const challenge = await prisma.twoFactorChallenge.update({
      where: { id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });

    return challenge.attempts;
  },

  async consumeChallenge(id, now) {
    const result = await prisma.twoFactorChallenge.updateMany({
      where: { id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });

    return result.count === 1;
  },

  findUser(userId) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        deletedAt: true,
        emailVerifiedAt: true,
        memberships: {
          where: { status: "active", organization: { deletedAt: null } },
          select: { organizationId: true, role: true },
        },
      },
    });
  },

  async findFirstOrganization(userId) {
    const membership = await prisma.membership.findFirst({
      where: { userId, status: "active", organization: { deletedAt: null } },
      orderBy: { createdAt: "asc" },
      select: { organizationId: true },
    });

    return membership?.organizationId ?? null;
  },
};
