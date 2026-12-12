import { prisma } from "../../lib/prisma.js";

import type { MembershipRole } from "@prisma/client";

export interface CreateUserInput {
  email: string;
  name?: string;
  passwordHash?: string;
}

export interface AuthUserRecord {
  id: string;
  email: string;
  name: string | null;
  emailVerifiedAt: Date | null;
  deletedAt: Date | null;
}

export interface AllowedOrganizationRecord {
  id: string;
  defaultRole: MembershipRole;
}

export interface VerificationTokenRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
  user: AuthUserRecord;
}

export interface CreatePendingRegistrationInput {
  email: string;
  name?: string | undefined;
  passwordHash: string;
  organizationId: string;
  role: MembershipRole;
  tokenHash: string;
  tokenExpiresAt: Date;
}

export interface CreateVerificationTokenInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface AuthRepository {
  findOrganizationByEmailDomain(domain: string): Promise<AllowedOrganizationRecord | null>;
  findAuthUserByEmail(email: string): Promise<AuthUserRecord | null>;
  createPendingRegistration(input: CreatePendingRegistrationInput): Promise<AuthUserRecord>;
  deleteUserById(userId: string): Promise<void>;
  createVerificationToken(input: CreateVerificationTokenInput): Promise<void>;
  invalidateVerificationTokens(userId: string, now: Date): Promise<void>;
  findVerificationToken(tokenHash: string): Promise<VerificationTokenRecord | null>;
  consumeVerificationToken(id: string, userId: string, now: Date): Promise<boolean>;
}

const authUserSelect = {
  id: true,
  email: true,
  name: true,
  emailVerifiedAt: true,
  deletedAt: true,
} as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function createUser(input: CreateUserInput) {
  return prisma.user.create({
    data: {
      email: normalizeEmail(input.email),
      name: input.name,
      passwordHash: input.passwordHash,
    },
  });
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: {
      email: normalizeEmail(email),
    },
  });
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: {
      id,
    },
  });
}

export const authRepository: AuthRepository = {
  async findOrganizationByEmailDomain(domain: string): Promise<AllowedOrganizationRecord | null> {
    return prisma.organization.findFirst({
      where: {
        deletedAt: null,
        allowedEmailDomains: {
          has: domain,
        },
      },
      orderBy: {
        createdAt: "asc",
      },
      select: {
        id: true,
        defaultRole: true,
      },
    });
  },

  async findAuthUserByEmail(email: string): Promise<AuthUserRecord | null> {
    return prisma.user.findUnique({
      where: {
        email: normalizeEmail(email),
      },
      select: authUserSelect,
    });
  },

  async createPendingRegistration(input: CreatePendingRegistrationInput): Promise<AuthUserRecord> {
    return prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          email: normalizeEmail(input.email),
          name: input.name,
          passwordHash: input.passwordHash,
        },
        select: authUserSelect,
      });

      await transaction.membership.create({
        data: {
          organizationId: input.organizationId,
          userId: user.id,
          role: input.role,
          status: "invited",
        },
      });

      await transaction.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: input.tokenHash,
          expiresAt: input.tokenExpiresAt,
        },
      });

      return user;
    });
  },

  async deleteUserById(userId: string): Promise<void> {
    await prisma.user.deleteMany({
      where: {
        id: userId,
      },
    });
  },

  async createVerificationToken(input: CreateVerificationTokenInput): Promise<void> {
    await prisma.emailVerificationToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  },

  async invalidateVerificationTokens(userId: string, now: Date): Promise<void> {
    await prisma.emailVerificationToken.updateMany({
      where: {
        userId,
        usedAt: null,
      },
      data: {
        usedAt: now,
      },
    });
  },

  async findVerificationToken(tokenHash: string): Promise<VerificationTokenRecord | null> {
    return prisma.emailVerificationToken.findUnique({
      where: {
        tokenHash,
      },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: {
          select: authUserSelect,
        },
      },
    });
  },

  async consumeVerificationToken(id: string, userId: string, now: Date): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.emailVerificationToken.updateMany({
        where: {
          id,
          userId,
          usedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        data: {
          usedAt: now,
        },
      });

      if (consumed.count === 0) {
        return false;
      }

      await transaction.user.updateMany({
        where: {
          id: userId,
          emailVerifiedAt: null,
          deletedAt: null,
        },
        data: {
          emailVerifiedAt: now,
        },
      });

      await transaction.membership.updateMany({
        where: {
          userId,
          status: "invited",
        },
        data: {
          status: "active",
        },
      });

      return true;
    });
  },
};
