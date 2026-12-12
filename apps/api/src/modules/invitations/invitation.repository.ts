import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { InvitationRole, InvitationRecord } from "./invitation.service.js";

export interface CreateInvitationRecordInput {
  organizationId: string;
  email: string;
  role: InvitationRole;
  tokenHash: string;
  expiresAt: Date;
  invitedById: string;
}

export interface InvitationWithOrganizationRecord extends InvitationRecord {
  organization: {
    name: string;
    slug: string;
    deletedAt: Date | null;
  };
}

export interface AcceptedInvitationRecord {
  invitationId: string;
  membershipId: string;
  role: InvitationRole;
  email: string;
  organizationId: string;
}

export interface InvitationServiceRepository {
  create(input: CreateInvitationRecordInput): Promise<InvitationRecord>;
  deleteById(id: string): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<InvitationWithOrganizationRecord | null>;
  findById(tenant: TenantContext, id: string): Promise<InvitationRecord | null>;
  listPending(tenant: TenantContext, now: Date): Promise<InvitationRecord[]>;
  revoke(tenant: TenantContext, id: string, now: Date): Promise<number>;
  findActiveMembershipByEmail(tenant: TenantContext, email: string): Promise<{ id: string } | null>;
  findPendingByEmail(
    tenant: TenantContext,
    email: string,
    now: Date,
  ): Promise<InvitationRecord | null>;
  findUserByEmail(
    email: string,
  ): Promise<{ id: string; email: string; deletedAt: Date | null } | null>;
  findUserById(id: string): Promise<{ id: string; email: string; deletedAt: Date | null } | null>;
  acceptForExistingUser(input: {
    invitationId: string;
    organizationId: string;
    userId: string;
    role: InvitationRole;
    now: Date;
  }): Promise<AcceptedInvitationRecord | null>;
  acceptForNewUser(input: {
    invitationId: string;
    organizationId: string;
    email: string;
    name?: string | undefined;
    passwordHash: string;
    role: InvitationRole;
    now: Date;
  }): Promise<AcceptedInvitationRecord | null>;
}

const invitationSelect = {
  id: true,
  organizationId: true,
  email: true,
  role: true,
  tokenHash: true,
  expiresAt: true,
  acceptedAt: true,
  revokedAt: true,
  createdAt: true,
} as const;

export const invitationServiceRepository: InvitationServiceRepository = {
  async create(input) {
    return prisma.invitation.create({
      data: input,
      select: invitationSelect,
    });
  },

  async deleteById(id) {
    await prisma.invitation.deleteMany({ where: { id } });
  },

  async findByTokenHash(tokenHash) {
    return prisma.invitation.findUnique({
      where: { tokenHash },
      select: {
        ...invitationSelect,
        organization: {
          select: {
            name: true,
            slug: true,
            deletedAt: true,
          },
        },
      },
    });
  },

  async findById(tenant, id) {
    return prisma.invitation.findFirst({
      where: {
        id,
        ...tenantWhere(tenant),
      },
      select: invitationSelect,
    });
  },

  async listPending(tenant, now) {
    return prisma.invitation.findMany({
      where: {
        ...tenantWhere(tenant),
        acceptedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      select: invitationSelect,
    });
  },

  async revoke(tenant, id, now) {
    const result = await prisma.invitation.updateMany({
      where: {
        id,
        ...tenantWhere(tenant),
        acceptedAt: null,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });

    return result.count;
  },

  async findActiveMembershipByEmail(tenant, email) {
    return prisma.membership.findFirst({
      where: {
        ...tenantWhere(tenant),
        status: "active",
        user: {
          email,
          deletedAt: null,
        },
      },
      select: {
        id: true,
      },
    });
  },

  async findPendingByEmail(tenant, email, now) {
    return prisma.invitation.findFirst({
      where: {
        ...tenantWhere(tenant),
        email,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      select: invitationSelect,
    });
  },

  async findUserByEmail(email) {
    return prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, deletedAt: true },
    });
  },

  async findUserById(id) {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, deletedAt: true },
    });
  },

  async acceptForExistingUser(input) {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.invitation.updateMany({
        where: {
          id: input.invitationId,
          organizationId: input.organizationId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: {
            gt: input.now,
          },
        },
        data: {
          acceptedAt: input.now,
        },
      });

      if (consumed.count === 0) {
        return null;
      }

      const membership = await transaction.membership.upsert({
        where: {
          organizationId_userId: {
            organizationId: input.organizationId,
            userId: input.userId,
          },
        },
        update: {
          role: input.role,
          status: "active",
        },
        create: {
          organizationId: input.organizationId,
          userId: input.userId,
          role: input.role,
          status: "active",
        },
        select: {
          id: true,
        },
      });

      const invitation = await transaction.invitation.findUniqueOrThrow({
        where: { id: input.invitationId },
        select: { email: true },
      });

      return {
        invitationId: input.invitationId,
        membershipId: membership.id,
        role: input.role,
        email: invitation.email,
        organizationId: input.organizationId,
      };
    });
  },

  async acceptForNewUser(input) {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.invitation.updateMany({
        where: {
          id: input.invitationId,
          organizationId: input.organizationId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: {
            gt: input.now,
          },
        },
        data: {
          acceptedAt: input.now,
        },
      });

      if (consumed.count === 0) {
        return null;
      }

      const user = await transaction.user.create({
        data: {
          email: input.email,
          name: input.name,
          passwordHash: input.passwordHash,
          emailVerifiedAt: input.now,
        },
        select: {
          id: true,
        },
      });

      const membership = await transaction.membership.create({
        data: {
          organizationId: input.organizationId,
          userId: user.id,
          role: input.role,
          status: "active",
        },
        select: {
          id: true,
        },
      });

      return {
        invitationId: input.invitationId,
        membershipId: membership.id,
        role: input.role,
        email: input.email,
        organizationId: input.organizationId,
      };
    });
  },
};
