import { prisma } from "../../lib/prisma.js";

import type { TenantRole } from "./tenant.service.js";

export interface TenantMembershipRecord {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  userId: string;
  role: TenantRole;
  email: string;
  name: string | null;
  emailVerifiedAt: Date | null;
  userDeletedAt: Date | null;
}

export interface TenantRepository {
  findActiveMembership(
    userId: string,
    organizationId?: string,
  ): Promise<TenantMembershipRecord | null>;
}

export const tenantRepository: TenantRepository = {
  async findActiveMembership(userId, organizationId) {
    const membership = await prisma.membership.findFirst({
      where: {
        userId,
        status: "active",
        ...(organizationId ? { organizationId } : {}),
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
        userId: true,
        role: true,
        organization: {
          select: {
            name: true,
            slug: true,
          },
        },
        user: {
          select: {
            email: true,
            name: true,
            emailVerifiedAt: true,
            deletedAt: true,
          },
        },
      },
    });

    if (!membership) {
      return null;
    }

    return {
      membershipId: membership.id,
      organizationId: membership.organizationId,
      organizationName: membership.organization.name,
      organizationSlug: membership.organization.slug,
      userId: membership.userId,
      role: membership.role,
      email: membership.user.email,
      name: membership.user.name,
      emailVerifiedAt: membership.user.emailVerifiedAt,
      userDeletedAt: membership.user.deletedAt,
    };
  },
};
