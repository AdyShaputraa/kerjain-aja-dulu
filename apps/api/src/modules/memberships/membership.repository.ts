import { prisma } from "../../lib/prisma.js";

import type { MembershipRole } from "./membership.service.js";

export type MembershipStatus = "active" | "invited" | "suspended";

export interface EnsureMembershipInput {
  organizationId: string;
  userId: string;
  role: MembershipRole;
  status?: MembershipStatus;
}

export async function ensureMembership(input: EnsureMembershipInput) {
  return prisma.membership.upsert({
    where: {
      organizationId_userId: {
        organizationId: input.organizationId,
        userId: input.userId,
      },
    },
    update: {
      role: input.role,
      status: input.status ?? "active",
    },
    create: {
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
      status: input.status ?? "active",
    },
  });
}

export async function findMembership(organizationId: string, userId: string) {
  return prisma.membership.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
    },
  });
}

export async function countActiveOwners(organizationId: string): Promise<number> {
  return prisma.membership.count({
    where: {
      organizationId,
      role: "owner",
      status: "active",
    },
  });
}

export async function updateMembershipRole(id: string, role: MembershipRole) {
  return prisma.membership.update({
    where: {
      id,
    },
    data: {
      role,
    },
  });
}

export async function deleteMembership(id: string) {
  return prisma.membership.delete({
    where: {
      id,
    },
  });
}
