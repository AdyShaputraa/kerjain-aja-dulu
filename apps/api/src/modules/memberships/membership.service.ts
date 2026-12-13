import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { AuditWriter } from "../audit/audit.service.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type {
  MembershipServiceRepository,
  MembershipMemberRecord,
} from "./membership.repository.js";
import type { Logger } from "pino";

export const MEMBERSHIP_ROLES = ["owner", "admin", "member", "viewer"] as const;

export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export type MembershipStatus = "active" | "invited" | "suspended";

const ROLE_RANK: Record<MembershipRole, number> = {
  owner: 4,
  admin: 3,
  member: 2,
  viewer: 1,
};

export function roleRank(role: MembershipRole): number {
  return ROLE_RANK[role];
}

export function assertCanAssignRole(actorRole: MembershipRole, targetRole: MembershipRole): void {
  if (actorRole === "owner") {
    return;
  }

  if (actorRole === "admin" && (targetRole === "member" || targetRole === "viewer")) {
    return;
  }

  throw new AppError(403, "Forbidden", "Actor cannot assign the requested organization role.", {
    code: "ROLE_ASSIGNMENT_FORBIDDEN",
  });
}

export function assertCanManageTarget(actorRole: MembershipRole, targetRole: MembershipRole): void {
  if (actorRole === "owner") {
    return;
  }

  if (actorRole === "admin" && (targetRole === "member" || targetRole === "viewer")) {
    return;
  }

  throw new AppError(403, "Forbidden", "Actor cannot manage this organization member.", {
    code: "MEMBER_MANAGEMENT_FORBIDDEN",
  });
}

export function assertCanReduceOwnerCount(
  currentRole: MembershipRole,
  nextRole: MembershipRole,
  activeOwnerCount: number,
): void {
  if (currentRole === "owner" && nextRole !== "owner" && activeOwnerCount <= 1) {
    throw new AppError(409, "Conflict", "Cannot remove the last active owner.", {
      code: "LAST_OWNER",
    });
  }
}

export function assertCanRemoveMember(currentRole: MembershipRole, activeOwnerCount: number): void {
  assertCanReduceOwnerCount(currentRole, "viewer", activeOwnerCount);
}

export interface MembershipActor {
  userId: string;
  role: MembershipRole;
  tenant: TenantContext;
}

export interface MembershipServiceDeps {
  repository: MembershipServiceRepository;
  logger?: Pick<Logger, "info">;
  audit?: AuditWriter;
}

export interface MembershipService {
  list(context: MembershipActor): Promise<MembershipMemberRecord[]>;
  updateRole(
    context: MembershipActor,
    membershipId: string,
    role: MembershipRole,
  ): Promise<MembershipMemberRecord>;
  remove(context: MembershipActor, membershipId: string): Promise<void>;
}

function canReadMembers(role: MembershipRole): boolean {
  return MEMBERSHIP_ROLES.includes(role);
}

function canManageMembers(role: MembershipRole): boolean {
  return role === "owner" || role === "admin";
}

export function createMembershipService(deps: MembershipServiceDeps): MembershipService {
  const logger = deps.logger;

  return {
    async list(context) {
      if (!canReadMembers(context.role)) {
        throw new AppError(403, "Forbidden", "You do not have permission to view members.", {
          code: "FORBIDDEN",
        });
      }

      const members = await deps.repository.listMembers(context.tenant);

      return [...members].sort((left, right) => {
        const rank = roleRank(right.role) - roleRank(left.role);

        return rank !== 0 ? rank : left.createdAt.getTime() - right.createdAt.getTime();
      });
    },

    async updateRole(context, membershipId, role) {
      if (!canManageMembers(context.role)) {
        throw new AppError(403, "Forbidden", "You do not have permission to change roles.", {
          code: "FORBIDDEN",
        });
      }

      const target = requireTenantResource(
        await deps.repository.findMemberById(context.tenant, membershipId),
      );

      assertCanManageTarget(context.role, target.role);
      assertCanAssignRole(context.role, role);

      if (target.role === "owner" && role !== "owner") {
        assertCanReduceOwnerCount(
          target.role,
          role,
          await deps.repository.countActiveOwners(context.tenant),
        );
      }

      const updated = await deps.repository.updateRole(context.tenant, target.id, role);

      if (updated === 0) {
        requireTenantResource(null);
      }

      logger?.info(
        {
          event: "membership.role_changed",
          organizationId: context.tenant.organizationId,
          membershipId: target.id,
          userId: target.userId,
          previousRole: target.role,
          role,
          actorId: context.userId,
        },
        "Membership event",
      );
      await deps.audit?.record({
        organizationId: context.tenant.organizationId,
        actorId: context.userId,
        action: "membership.role_changed",
        entityType: "membership",
        entityId: target.id,
        metadata: {
          targetUserId: target.userId,
          previousRole: target.role,
          role,
        },
      });

      return { ...target, role };
    },

    async remove(context, membershipId) {
      if (!canManageMembers(context.role)) {
        throw new AppError(403, "Forbidden", "You do not have permission to remove members.", {
          code: "FORBIDDEN",
        });
      }

      const target = requireTenantResource(
        await deps.repository.findMemberById(context.tenant, membershipId),
      );

      assertCanManageTarget(context.role, target.role);
      assertCanRemoveMember(target.role, await deps.repository.countActiveOwners(context.tenant));

      const deleted = await deps.repository.deleteMember(context.tenant, target.id);

      if (deleted === 0) {
        requireTenantResource(null);
      }

      logger?.info(
        {
          event: "membership.removed",
          organizationId: context.tenant.organizationId,
          membershipId: target.id,
          userId: target.userId,
          actorId: context.userId,
        },
        "Membership event",
      );
      await deps.audit?.record({
        organizationId: context.tenant.organizationId,
        actorId: context.userId,
        action: "membership.removed",
        entityType: "membership",
        entityId: target.id,
        metadata: { targetUserId: target.userId, role: target.role },
      });
    },
  };
}
