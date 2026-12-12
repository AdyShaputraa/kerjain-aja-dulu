import { prisma } from "../../lib/prisma.js";

import type { MembershipRole, MembershipStatus, OAuthProvider } from "@prisma/client";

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

export interface UserCredentialsRecord extends AuthUserRecord {
  locale: string;
  timezone: string;
  passwordHash: string | null;
}

export interface AuthProfileRecord {
  id: string;
  email: string;
  name: string | null;
  locale: string;
  timezone: string;
  emailVerifiedAt: Date | null;
  deletedAt: Date | null;
}

export interface MembershipSummaryRecord {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: MembershipRole;
  status: "active";
}

export interface MeRecord {
  user: AuthProfileRecord;
  memberships: MembershipSummaryRecord[];
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
  user: {
    deletedAt: Date | null;
  };
}

export interface UserPasswordRecord {
  id: string;
  passwordHash: string | null;
  deletedAt: Date | null;
  emailVerifiedAt: Date | null;
}

export interface CreateOAuthUserInput {
  email: string;
  name?: string | undefined;
  provider: OAuthProvider;
  providerAccountId: string;
  organizationId: string;
  role: MembershipRole;
  verifiedAt: Date;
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

export interface CreateRefreshTokenInput {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface CreatePasswordResetTokenInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RotateRefreshTokenInput {
  tokenHash: string;
  nextTokenHash: string;
  nextExpiresAt: Date;
  now: Date;
}

export type RotateRefreshTokenResult =
  | { status: "rotated"; userId: string; familyId: string }
  | { status: "not_found" }
  | { status: "expired"; userId: string }
  | { status: "revoked"; userId: string; familyId: string }
  | { status: "reuse"; userId: string; familyId: string }
  | { status: "user_invalid"; userId: string; familyId: string };

interface LockedRefreshTokenRow {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
  userDeletedAt: Date | null;
  userEmailVerifiedAt: Date | null;
}

export interface AuthRepository {
  findOrganizationByEmailDomain(domain: string): Promise<AllowedOrganizationRecord | null>;
  findAuthUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserCredentialsByEmail(email: string): Promise<UserCredentialsRecord | null>;
  createPendingRegistration(input: CreatePendingRegistrationInput): Promise<AuthUserRecord>;
  deleteUserById(userId: string): Promise<void>;
  createVerificationToken(input: CreateVerificationTokenInput): Promise<void>;
  invalidateVerificationTokens(userId: string, now: Date): Promise<void>;
  findVerificationToken(tokenHash: string): Promise<VerificationTokenRecord | null>;
  consumeVerificationToken(id: string, userId: string, now: Date): Promise<boolean>;
  createRefreshToken(input: CreateRefreshTokenInput): Promise<void>;
  findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null>;
  revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void>;
  rotateRefreshToken(input: RotateRefreshTokenInput): Promise<RotateRefreshTokenResult>;
  createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<void>;
  invalidatePasswordResetTokens(userId: string, now: Date): Promise<void>;
  findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null>;
  consumePasswordResetToken(
    id: string,
    userId: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean>;
  findUserPasswordById(userId: string): Promise<UserPasswordRecord | null>;
  updatePasswordAndRevokeSessions(userId: string, passwordHash: string, now: Date): Promise<void>;
  findOAuthAccount(
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<{ userId: string } | null>;
  findAuthUserById(userId: string): Promise<AuthUserRecord | null>;
  createOAuthUser(input: CreateOAuthUserInput): Promise<AuthUserRecord>;
  linkOAuthAccount(
    userId: string,
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<void>;
  listMembershipStatuses(userId: string): Promise<MembershipStatus[]>;
  activateMemberships(userId: string): Promise<void>;
  ensureOAuthMembership(
    userId: string,
    organizationId: string,
    role: MembershipRole,
  ): Promise<void>;
  markUserEmailVerified(userId: string, now: Date): Promise<void>;
  findMe(userId: string): Promise<MeRecord | null>;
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

  async findUserCredentialsByEmail(email: string): Promise<UserCredentialsRecord | null> {
    return prisma.user.findUnique({
      where: {
        email: normalizeEmail(email),
      },
      select: {
        ...authUserSelect,
        locale: true,
        timezone: true,
        passwordHash: true,
      },
    });
  },

  async createRefreshToken(input: CreateRefreshTokenInput): Promise<void> {
    await prisma.refreshToken.create({
      data: {
        userId: input.userId,
        familyId: input.familyId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  },

  async findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return prisma.refreshToken.findUnique({
      where: {
        tokenHash,
      },
      select: {
        id: true,
        userId: true,
        familyId: true,
        expiresAt: true,
        revokedAt: true,
      },
    });
  },

  async revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: {
        familyId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });
  },

  async rotateRefreshToken(input: RotateRefreshTokenInput): Promise<RotateRefreshTokenResult> {
    return prisma.$transaction(async (transaction) => {
      const rows = await transaction.$queryRaw<LockedRefreshTokenRow[]>`
        SELECT
          rt.id,
          rt.user_id AS "userId",
          rt.family_id AS "familyId",
          rt.expires_at AS "expiresAt",
          rt.revoked_at AS "revokedAt",
          rt.replaced_by_id AS "replacedById",
          u.deleted_at AS "userDeletedAt",
          u.email_verified_at AS "userEmailVerifiedAt"
        FROM refresh_tokens rt
        JOIN users u ON u.id = rt.user_id
        WHERE rt.token_hash = ${input.tokenHash}
        FOR UPDATE OF rt
      `;
      const current = rows[0];

      if (!current) {
        return { status: "not_found" };
      }

      if (current.revokedAt !== null) {
        await transaction.refreshToken.updateMany({
          where: {
            familyId: current.familyId,
            revokedAt: null,
          },
          data: {
            revokedAt: input.now,
          },
        });

        return current.replacedById === null
          ? { status: "revoked", userId: current.userId, familyId: current.familyId }
          : { status: "reuse", userId: current.userId, familyId: current.familyId };
      }

      if (current.expiresAt.getTime() <= input.now.getTime()) {
        await transaction.refreshToken.updateMany({
          where: {
            id: current.id,
            revokedAt: null,
          },
          data: {
            revokedAt: input.now,
          },
        });

        return { status: "expired", userId: current.userId };
      }

      if (current.userDeletedAt !== null || current.userEmailVerifiedAt === null) {
        await transaction.refreshToken.updateMany({
          where: {
            familyId: current.familyId,
            revokedAt: null,
          },
          data: {
            revokedAt: input.now,
          },
        });

        return { status: "user_invalid", userId: current.userId, familyId: current.familyId };
      }

      const next = await transaction.refreshToken.create({
        data: {
          userId: current.userId,
          familyId: current.familyId,
          tokenHash: input.nextTokenHash,
          expiresAt: input.nextExpiresAt,
        },
        select: {
          id: true,
        },
      });

      await transaction.refreshToken.update({
        where: {
          id: current.id,
        },
        data: {
          revokedAt: input.now,
          replacedById: next.id,
        },
      });

      return { status: "rotated", userId: current.userId, familyId: current.familyId };
    });
  },

  async createPasswordResetToken(input: CreatePasswordResetTokenInput): Promise<void> {
    await prisma.passwordResetToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
  },

  async invalidatePasswordResetTokens(userId: string, now: Date): Promise<void> {
    await prisma.passwordResetToken.updateMany({
      where: {
        userId,
        usedAt: null,
      },
      data: {
        usedAt: now,
      },
    });
  },

  async findPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    return prisma.passwordResetToken.findUnique({
      where: {
        tokenHash,
      },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: {
          select: {
            deletedAt: true,
          },
        },
      },
    });
  },

  async consumePasswordResetToken(
    id: string,
    userId: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.updateMany({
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

      await transaction.user.update({
        where: {
          id: userId,
        },
        data: {
          passwordHash,
        },
      });

      await transaction.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      return true;
    });
  },

  async findUserPasswordById(userId: string): Promise<UserPasswordRecord | null> {
    return prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        passwordHash: true,
        deletedAt: true,
        emailVerifiedAt: true,
      },
    });
  },

  async updatePasswordAndRevokeSessions(
    userId: string,
    passwordHash: string,
    now: Date,
  ): Promise<void> {
    await prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: {
          id: userId,
        },
        data: {
          passwordHash,
        },
      });

      await transaction.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });
    });
  },

  async findOAuthAccount(
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<{ userId: string } | null> {
    return prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId,
        },
      },
      select: {
        userId: true,
      },
    });
  },

  async findAuthUserById(userId: string): Promise<AuthUserRecord | null> {
    return prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: authUserSelect,
    });
  },

  async createOAuthUser(input: CreateOAuthUserInput): Promise<AuthUserRecord> {
    return prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          email: normalizeEmail(input.email),
          name: input.name,
          emailVerifiedAt: input.verifiedAt,
        },
        select: authUserSelect,
      });

      await transaction.membership.create({
        data: {
          organizationId: input.organizationId,
          userId: user.id,
          role: input.role,
          status: "active",
        },
      });

      await transaction.account.create({
        data: {
          userId: user.id,
          provider: input.provider,
          providerAccountId: input.providerAccountId,
        },
      });

      return user;
    });
  },

  async linkOAuthAccount(
    userId: string,
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<void> {
    await prisma.account.createMany({
      data: [
        {
          userId,
          provider,
          providerAccountId,
        },
      ],
      skipDuplicates: true,
    });
  },

  async listMembershipStatuses(userId: string): Promise<MembershipStatus[]> {
    const memberships = await prisma.membership.findMany({
      where: {
        userId,
        organization: {
          deletedAt: null,
        },
      },
      select: {
        status: true,
      },
    });

    return memberships.map((membership) => membership.status);
  },

  async activateMemberships(userId: string): Promise<void> {
    await prisma.membership.updateMany({
      where: {
        userId,
        status: "invited",
      },
      data: {
        status: "active",
      },
    });
  },

  async ensureOAuthMembership(
    userId: string,
    organizationId: string,
    role: MembershipRole,
  ): Promise<void> {
    await prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId,
          userId,
        },
      },
      update: {
        status: "active",
        role,
      },
      create: {
        organizationId,
        userId,
        role,
        status: "active",
      },
    });
  },

  async markUserEmailVerified(userId: string, now: Date): Promise<void> {
    await prisma.user.updateMany({
      where: {
        id: userId,
        emailVerifiedAt: null,
      },
      data: {
        emailVerifiedAt: now,
      },
    });
  },

  async findMe(userId: string): Promise<MeRecord | null> {
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        email: true,
        name: true,
        locale: true,
        timezone: true,
        emailVerifiedAt: true,
        deletedAt: true,
        memberships: {
          where: {
            status: "active",
            organization: {
              deletedAt: null,
            },
          },
          orderBy: {
            createdAt: "asc",
          },
          select: {
            id: true,
            organizationId: true,
            role: true,
            organization: {
              select: {
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        locale: user.locale,
        timezone: user.timezone,
        emailVerifiedAt: user.emailVerifiedAt,
        deletedAt: user.deletedAt,
      },
      memberships: user.memberships.map((membership) => ({
        id: membership.id,
        organizationId: membership.organizationId,
        organizationName: membership.organization.name,
        organizationSlug: membership.organization.slug,
        role: membership.role,
        status: "active" as const,
      })),
    };
  },
};
