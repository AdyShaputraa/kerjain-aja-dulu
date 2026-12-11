import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { MembershipRole } from "./membership.service.js";

export type MembershipStatus = "active" | "invited" | "suspended";

export interface EnsureMembershipInput {
  userId: string;
  role: MembershipRole;
  status?: MembershipStatus;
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
  const result = await prisma.membership.updateMany({
    where: {
      id,
      ...tenantWhere(tenant),
    },
    data: {
      role,
    },
  });

  return result.count;
}

export async function deleteMembership(tenant: TenantContext, id: string): Promise<number> {
  const result = await prisma.membership.deleteMany({
    where: {
      id,
      ...tenantWhere(tenant),
    },
  });

  return result.count;
}
