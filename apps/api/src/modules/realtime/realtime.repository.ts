import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";

export interface RealtimeBoardRecord {
  id: string;
  projectId: string;
}

export interface RealtimeMemberRecord {
  userId: string;
  name: string | null;
  email: string;
}

export interface RealtimeServiceRepository {
  findBoard(tenant: TenantContext, boardId: string): Promise<RealtimeBoardRecord | null>;
  findProject(tenant: TenantContext, projectId: string): Promise<{ id: string } | null>;
  findActiveMember(tenant: TenantContext, userId: string): Promise<RealtimeMemberRecord | null>;
}

export const realtimeServiceRepository: RealtimeServiceRepository = {
  async findBoard(tenant, boardId) {
    const board = await prisma.board.findFirst({
      where: {
        id: boardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        project: { deletedAt: null },
      },
      select: {
        id: true,
        projectId: true,
      },
    });

    return board;
  },

  findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: { id: true },
    });
  },

  findActiveMember(tenant, userId) {
    return prisma.membership
      .findFirst({
        where: {
          ...tenantWhere(tenant),
          userId,
          status: "active",
          user: { deletedAt: null },
        },
        select: {
          userId: true,
          user: { select: { name: true, email: true } },
        },
      })
      .then((membership) =>
        membership
          ? {
              userId: membership.userId,
              name: membership.user.name,
              email: membership.user.email,
            }
          : null,
      );
  },
};
