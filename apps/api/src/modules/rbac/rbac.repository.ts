import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { OrganizationRole } from "./rbac.policy.js";

export interface OrganizationMembershipRecord {
  id: string;
  userId: string;
  role: OrganizationRole;
  status: "active" | "invited" | "suspended";
}

export interface ProjectMembershipRecord {
  projectId: string;
  userId: string;
  role: OrganizationRole;
}

export interface ProjectRbacRepository {
  findProject(tenant: TenantContext, projectId: string): Promise<{ id: string } | null>;
  findOrganizationMembership(
    tenant: TenantContext,
    userId: string,
  ): Promise<OrganizationMembershipRecord | null>;
  findProjectMembership(projectId: string, userId: string): Promise<ProjectMembershipRecord | null>;
  upsertProjectMembership(
    projectId: string,
    userId: string,
    role: OrganizationRole,
  ): Promise<ProjectMembershipRecord>;
  deleteProjectMembership(projectId: string, userId: string): Promise<number>;
}

export const projectRbacRepository: ProjectRbacRepository = {
  async findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });
  },

  async findOrganizationMembership(tenant, userId) {
    return prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          ...tenantWhere(tenant),
          userId,
        },
      },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
      },
    });
  },

  async findProjectMembership(projectId, userId) {
    return prisma.projectMembership.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
      select: {
        projectId: true,
        userId: true,
        role: true,
      },
    });
  },

  async upsertProjectMembership(projectId, userId, role) {
    return prisma.projectMembership.upsert({
      where: {
        projectId_userId: {
          projectId,
          userId,
        },
      },
      update: {
        role,
      },
      create: {
        projectId,
        userId,
        role,
      },
      select: {
        projectId: true,
        userId: true,
        role: true,
      },
    });
  },

  async deleteProjectMembership(projectId, userId) {
    const result = await prisma.projectMembership.deleteMany({
      where: {
        projectId,
        userId,
      },
    });

    return result.count;
  },
};
