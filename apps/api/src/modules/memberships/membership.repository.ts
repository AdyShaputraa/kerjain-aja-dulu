import { AppError } from "../../lib/app-error.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { MembershipRole, MembershipStatus } from "./membership.service.js";

export interface EnsureMembershipInput {
  userId: string;
  role: MembershipRole;
  status?: MembershipStatus;
}

export interface MembershipMemberRecord {
  id: string;
  userId: string;
  email: string;
  name: string | null;
  role: MembershipRole;
  status: MembershipStatus;
  createdAt: Date;
}

export interface MembershipServiceRepository {
  listMembers(tenant: TenantContext): Promise<MembershipMemberRecord[]>;
  findMemberById(tenant: TenantContext, id: string): Promise<MembershipMemberRecord | null>;
  countActiveOwners(tenant: TenantContext): Promise<number>;
  updateRole(tenant: TenantContext, id: string, role: MembershipRole): Promise<number>;
  deleteMember(tenant: TenantContext, id: string): Promise<number>;
}

export async function ensureMembership(tenant: TenantContext, input: EnsureMembershipInput) {
  return prisma.membership.upsert({
    where: {
      organizationId_userId: {
        ...tenantWhere(tenant),
        userId: input.userId,
      },
    },
    update: {
      role: input.role,
      status: input.status ?? "active",
    },
    create: {
      ...tenantWhere(tenant),
      userId: input.userId,
      role: input.role,
      status: input.status ?? "active",
    },
  });
}

export async function findMembership(tenant: TenantContext, userId: string) {
  return prisma.membership.findUnique({
    where: {
      organizationId_userId: {
        ...tenantWhere(tenant),
        userId,
      },
    },
  });
}

export async function countActiveOwners(tenant: TenantContext): Promise<number> {
  return prisma.membership.count({
    where: {
      ...tenantWhere(tenant),
      role: "owner",
      status: "active",
    },
  });
}

export async function updateMembershipRole(
  tenant: TenantContext,
  id: string,
  role: MembershipRole,
): Promise<number> {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`
      SELECT id FROM memberships
      WHERE organization_id = ${tenant.organizationId}::uuid
      FOR UPDATE
    `;

    const target = await transaction.membership.findFirst({
      where: {
        id,
        ...tenantWhere(tenant),
      },
      select: {
        role: true,
      },
    });

    if (!target) {
      return 0;
    }

    if (target.role === "owner" && role !== "owner") {
      const owners = await transaction.membership.count({
        where: {
          ...tenantWhere(tenant),
          role: "owner",
          status: "active",
        },
      });

      if (owners <= 1) {
        throw new AppError(409, "Conflict", "Cannot remove the last active owner.", {
          code: "LAST_OWNER",
        });
      }
    }

    const result = await transaction.membership.updateMany({
      where: {
        id,
        ...tenantWhere(tenant),
      },
      data: {
        role,
      },
    });

    return result.count;
  });
}

export async function deleteMembership(tenant: TenantContext, id: string): Promise<number> {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`
      SELECT id FROM memberships
      WHERE organization_id = ${tenant.organizationId}::uuid
      FOR UPDATE
    `;

    const target = await transaction.membership.findFirst({
      where: {
        id,
        ...tenantWhere(tenant),
      },
      select: {
        role: true,
      },
    });

    if (!target) {
      return 0;
    }

    if (target.role === "owner") {
      const owners = await transaction.membership.count({
        where: {
          ...tenantWhere(tenant),
          role: "owner",
          status: "active",
        },
      });

      if (owners <= 1) {
        throw new AppError(409, "Conflict", "Cannot remove the last active owner.", {
          code: "LAST_OWNER",
        });
      }
    }

    const result = await transaction.membership.deleteMany({
      where: {
        id,
        ...tenantWhere(tenant),
      },
    });

    return result.count;
  });
}

export const membershipServiceRepository: MembershipServiceRepository = {
  async listMembers(tenant) {
    return prisma.membership
      .findMany({
        where: {
          ...tenantWhere(tenant),
          status: "active",
          user: {
            deletedAt: null,
          },
        },
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          userId: true,
          role: true,
          status: true,
          createdAt: true,
          user: {
            select: {
              email: true,
              name: true,
            },
          },
        },
      })
      .then((memberships) =>
        memberships.map((membership) => ({
          id: membership.id,
          userId: membership.userId,
          email: membership.user.email,
          name: membership.user.name,
          role: membership.role,
          status: membership.status,
          createdAt: membership.createdAt,
        })),
      );
  },

  async findMemberById(tenant, id) {
    const membership = await prisma.membership.findFirst({
      where: {
        id,
        ...tenantWhere(tenant),
      },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        createdAt: true,
        user: {
          select: {
            email: true,
            name: true,
            deletedAt: true,
          },
        },
      },
    });

    if (!membership || membership.user.deletedAt !== null) {
      return null;
    }

    return {
      id: membership.id,
      userId: membership.userId,
      email: membership.user.email,
      name: membership.user.name,
      role: membership.role,
      status: membership.status,
      createdAt: membership.createdAt,
    };
  },

  countActiveOwners,

  async updateRole(tenant, id, role) {
    return updateMembershipRole(tenant, id, role);
  },

  async deleteMember(tenant, id) {
    return deleteMembership(tenant, id);
  },
};
