import { prisma } from "../../lib/prisma.js";

import type { MembershipRole, Prisma, SsoProvider, SsoTestStatus } from "@prisma/client";

export interface SsoConfigRecord {
  id: string;
  organizationId: string;
  provider: SsoProvider;
  enabled: boolean;
  enforced: boolean;
  issuer: string | null;
  clientId: string | null;
  clientSecretEncrypted: string | null;
  metadataUrl: string | null;
  ssoUrl: string | null;
  certificate: string | null;
  attributeMapping: unknown;
  roleMapping: unknown;
  testedAt: Date | null;
  testStatus: SsoTestStatus | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SsoConfigWrite {
  provider?: SsoProvider;
  enabled?: boolean;
  enforced?: boolean;
  issuer?: string;
  clientId?: string;
  clientSecretEncrypted?: string;
  metadataUrl?: string;
  ssoUrl?: string;
  certificate?: string;
  attributeMapping?: Prisma.InputJsonValue;
  roleMapping?: Prisma.InputJsonValue;
  resetTest?: boolean;
}

export interface SsoOrganizationRecord {
  id: string;
  name: string;
  slug: string;
  allowedEmailDomains: string[];
  defaultRole: MembershipRole;
}

export interface SsoIdentityUserRecord {
  id: string;
  email: string;
  name: string | null;
  emailVerifiedAt: Date | null;
  deletedAt: Date | null;
}

export interface SsoMembershipRecord {
  id: string;
  role: MembershipRole;
  status: "active" | "invited" | "suspended";
}

export interface SsoEnforcedMembership {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: MembershipRole;
}

export interface SsoServiceRepository {
  findByOrganizationId(organizationId: string): Promise<SsoConfigRecord | null>;
  upsert(organizationId: string, input: SsoConfigWrite): Promise<SsoConfigRecord>;
  markTested(
    organizationId: string,
    status: SsoTestStatus,
    testedAt: Date,
  ): Promise<SsoConfigRecord>;
  findOrganizationBySlug(slug: string): Promise<SsoOrganizationRecord | null>;
  findUserByEmail(email: string): Promise<SsoIdentityUserRecord | null>;
  findMembership(organizationId: string, userId: string): Promise<SsoMembershipRecord | null>;
  createProvisionedUser(input: {
    email: string;
    name: string | null;
    organizationId: string;
    role: MembershipRole;
    now: Date;
  }): Promise<{ userId: string; membershipId: string }>;
  markEmailVerified(userId: string, now: Date): Promise<void>;
  ensureMembership(input: {
    userId: string;
    organizationId: string;
    role: MembershipRole;
  }): Promise<{ membershipId: string; created: boolean }>;
  activateMembership(membershipId: string): Promise<void>;
  updateMembershipRole(membershipId: string, role: MembershipRole): Promise<void>;
  listEnforcedMemberships(userId: string): Promise<SsoEnforcedMembership[]>;
}

const configSelect = {
  id: true,
  organizationId: true,
  provider: true,
  enabled: true,
  enforced: true,
  issuer: true,
  clientId: true,
  clientSecretEncrypted: true,
  metadataUrl: true,
  ssoUrl: true,
  certificate: true,
  attributeMapping: true,
  roleMapping: true,
  testedAt: true,
  testStatus: true,
  createdAt: true,
  updatedAt: true,
} as const;

function uniqueConstraint(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "P2002";
}

export const ssoRepository: SsoServiceRepository = {
  findByOrganizationId(organizationId) {
    return prisma.ssoConfig.findUnique({
      where: { organizationId },
      select: configSelect,
    });
  },

  upsert(organizationId, input) {
    const { resetTest, ...values } = input;
    const data = {
      ...values,
      ...(resetTest ? { testedAt: null, testStatus: null } : {}),
    } as Prisma.SsoConfigUncheckedUpdateInput;

    return prisma.ssoConfig.upsert({
      where: { organizationId },
      create: {
        ...(data as Prisma.SsoConfigUncheckedCreateInput),
        organizationId,
      },
      update: data,
      select: configSelect,
    });
  },

  markTested(organizationId, status, testedAt) {
    return prisma.ssoConfig.update({
      where: { organizationId },
      data: { testStatus: status, testedAt },
      select: configSelect,
    });
  },

  findOrganizationBySlug(slug) {
    return prisma.organization.findFirst({
      where: { slug, deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        allowedEmailDomains: true,
        defaultRole: true,
      },
    });
  },

  findUserByEmail(email) {
    return prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerifiedAt: true,
        deletedAt: true,
      },
    });
  },

  async findMembership(organizationId, userId) {
    return prisma.membership.findUnique({
      where: { organizationId_userId: { userId, organizationId } },
      select: { id: true, role: true, status: true },
    });
  },

  async createProvisionedUser(input) {
    try {
      return await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: input.email,
            name: input.name,
            emailVerifiedAt: input.now,
          },
          select: { id: true },
        });
        const membership = await tx.membership.create({
          data: {
            userId: user.id,
            organizationId: input.organizationId,
            role: input.role,
            status: "active",
          },
          select: { id: true },
        });

        return { userId: user.id, membershipId: membership.id };
      });
    } catch (error) {
      if (!uniqueConstraint(error)) {
        throw error;
      }

      const user = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });

      if (!user) {
        throw error;
      }

      const membership = await this.ensureMembership({
        userId: user.id,
        organizationId: input.organizationId,
        role: input.role,
      });

      return { userId: user.id, membershipId: membership.membershipId };
    }
  },

  async markEmailVerified(userId, now) {
    await prisma.user.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
  },

  async ensureMembership(input) {
    const existing = await prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          userId: input.userId,
          organizationId: input.organizationId,
        },
      },
      select: { id: true, status: true },
    });

    if (existing) {
      if (existing.status === "invited") {
        await this.activateMembership(existing.id);
      }

      return { membershipId: existing.id, created: false };
    }

    const membership = await prisma.membership.create({
      data: {
        userId: input.userId,
        organizationId: input.organizationId,
        role: input.role,
        status: "active",
      },
      select: { id: true },
    });

    return { membershipId: membership.id, created: true };
  },

  async activateMembership(membershipId) {
    await prisma.membership.updateMany({
      where: { id: membershipId, status: "invited" },
      data: { status: "active" },
    });
  },

  async updateMembershipRole(membershipId, role) {
    await prisma.membership.updateMany({
      where: { id: membershipId },
      data: { role },
    });
  },

  async listEnforcedMemberships(userId) {
    const memberships = await prisma.membership.findMany({
      where: {
        userId,
        status: "active",
        organization: { deletedAt: null, ssoConfig: { is: { enforced: true } } },
      },
      select: {
        organizationId: true,
        role: true,
        organization: { select: { name: true, slug: true } },
      },
    });

    return memberships.map((membership) => ({
      organizationId: membership.organizationId,
      organizationName: membership.organization.name,
      organizationSlug: membership.organization.slug,
      role: membership.role,
    }));
  },
};
