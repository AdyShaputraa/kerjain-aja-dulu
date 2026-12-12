import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { OrganizationRole } from "../rbac/rbac.policy.js";
import type { TenantContext } from "../tenancy/tenant-context.js";

export interface ProjectAccessMemberRecord {
  userId: string;
  email: string;
  name: string | null;
  organizationRole: OrganizationRole;
}

export interface ProjectOverrideRecord {
  userId: string;
  role: OrganizationRole;
}

export interface ProjectAccessRepository {
  findProject(tenant: TenantContext, projectId: string): Promise<{ id: string } | null>;
  listMembers(tenant: TenantContext): Promise<ProjectAccessMemberRecord[]>;
  listOverrides(projectId: string): Promise<ProjectOverrideRecord[]>;
  findMember(tenant: TenantContext, userId: string): Promise<ProjectAccessMemberRecord | null>;
}

function toMember(member: {
  userId: string;
  role: OrganizationRole;
  user: { email: string; name: string | null };
}): ProjectAccessMemberRecord {
  return {
    userId: member.userId,
    email: member.user.email,
    name: member.user.name,
    organizationRole: member.role,
  };
}

export const projectAccessRepository: ProjectAccessRepository = {
  async findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: { id: true },
    });
  },

  async listMembers(tenant) {
    const members = await prisma.membership.findMany({
      where: {
        ...tenantWhere(tenant),
        status: "active",
        user: {
          deletedAt: null,
        },
      },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        userId: true,
        role: true,
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    });

    return members.map(toMember);
  },

  async listOverrides(projectId) {
    return prisma.projectMembership.findMany({
      where: { projectId },
      select: {
        userId: true,
        role: true,
      },
    });
  },

  async findMember(tenant, userId) {
    const member = await prisma.membership.findFirst({
      where: {
        ...tenantWhere(tenant),
        userId,
        status: "active",
        user: {
          deletedAt: null,
        },
      },
      select: {
        userId: true,
        role: true,
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    });

    return member ? toMember(member) : null;
  },
};
