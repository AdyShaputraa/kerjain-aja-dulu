import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import {
  createRbacPolicy,
  isOrganizationRole,
  organizationRoleRank,
  type OrganizationRole,
  type RbacPolicy,
} from "./rbac.policy.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { ProjectRbacRepository } from "./rbac.repository.js";
import type { Logger } from "pino";

export interface ProjectActor {
  userId: string;
  role: OrganizationRole;
  tenant: TenantContext;
}

export interface EffectiveRole {
  role: OrganizationRole;
  source: "organization" | "project_override" | "admin_bypass";
}

export interface ProjectRoleAssignment {
  projectId: string;
  userId: string;
  role: OrganizationRole;
  effectiveRole: OrganizationRole;
}

export interface RbacServiceDeps {
  repository: ProjectRbacRepository;
  policy?: RbacPolicy;
  logger?: Pick<Logger, "info">;
}

export interface RbacService {
  setProjectRole(
    actor: ProjectActor,
    projectId: string,
    userId: string,
    role: OrganizationRole,
  ): Promise<ProjectRoleAssignment>;
  removeProjectRole(
    actor: ProjectActor,
    projectId: string,
    userId: string,
  ): Promise<{ projectId: string; userId: string; effectiveRole: OrganizationRole }>;
  getEffectiveRole(actor: ProjectActor, projectId: string, userId: string): Promise<EffectiveRole>;
}

const escalationError = (): AppError =>
  new AppError(403, "Forbidden", "A project role cannot exceed the member's organization role.", {
    code: "PROJECT_ROLE_ESCALATION",
  });

const bypassError = (): AppError =>
  new AppError(
    400,
    "Bad Request",
    "Owners and admins already have full project access; overrides only apply to members and viewers.",
    { code: "PROJECT_OVERRIDE_NOT_APPLICABLE" },
  );

/**
 * Resolves the role used for project authorization. Organization owners and
 * admins bypass overrides, and an override can only demote a member/viewer,
 * never promote them above their organization role.
 */
export function resolveEffectiveRole(
  organizationRole: OrganizationRole,
  overrideRole?: OrganizationRole | null,
): EffectiveRole {
  if (organizationRole === "owner" || organizationRole === "admin") {
    return { role: organizationRole, source: "admin_bypass" };
  }

  if (
    overrideRole &&
    isOrganizationRole(overrideRole) &&
    organizationRoleRank(overrideRole) <= organizationRoleRank(organizationRole)
  ) {
    return { role: overrideRole, source: "project_override" };
  }

  return { role: organizationRole, source: "organization" };
}

export function assertCanManageProjectOverride(
  actorRole: OrganizationRole,
  targetOrganizationRole: OrganizationRole,
  nextRole: OrganizationRole,
): void {
  if (actorRole !== "owner" && actorRole !== "admin") {
    throw new AppError(403, "Forbidden", "You do not have permission to manage project roles.", {
      code: "FORBIDDEN",
    });
  }

  if (targetOrganizationRole === "owner" || targetOrganizationRole === "admin") {
    throw bypassError();
  }

  if (
    organizationRoleRank(nextRole) > organizationRoleRank(targetOrganizationRole) ||
    organizationRoleRank(nextRole) > organizationRoleRank(actorRole)
  ) {
    throw escalationError();
  }
}

export function createRbacService(deps: RbacServiceDeps): RbacService {
  const policy = deps.policy ?? createRbacPolicy();
  const logger = deps.logger;

  async function loadTarget(actor: ProjectActor, projectId: string, userId: string) {
    const project = requireTenantResource(
      await deps.repository.findProject(actor.tenant, projectId),
    );
    const membership = requireTenantResource(
      await deps.repository.findOrganizationMembership(actor.tenant, userId),
    );

    if (membership.status !== "active") {
      requireTenantResource(null);
    }

    return { project, membership };
  }

  return {
    async setProjectRole(actor, projectId, userId, role) {
      policy.authorize(actor.role, "project_membership:manage");

      const { project, membership } = await loadTarget(actor, projectId, userId);

      assertCanManageProjectOverride(actor.role, membership.role, role);

      const assignment = await deps.repository.upsertProjectMembership(project.id, userId, role);
      const effective = resolveEffectiveRole(membership.role, assignment.role);

      logger?.info(
        {
          event: "project_membership.role_changed",
          organizationId: actor.tenant.organizationId,
          projectId: project.id,
          userId,
          role,
          actorId: actor.userId,
        },
        "RBAC event",
      );

      return {
        projectId: project.id,
        userId,
        role: assignment.role,
        effectiveRole: effective.role,
      };
    },

    async removeProjectRole(actor, projectId, userId) {
      policy.authorize(actor.role, "project_membership:manage");

      const { project, membership } = await loadTarget(actor, projectId, userId);

      await deps.repository.deleteProjectMembership(project.id, userId);

      logger?.info(
        {
          event: "project_membership.role_removed",
          organizationId: actor.tenant.organizationId,
          projectId: project.id,
          userId,
          actorId: actor.userId,
        },
        "RBAC event",
      );

      return {
        projectId: project.id,
        userId,
        effectiveRole: resolveEffectiveRole(membership.role).role,
      };
    },

    async getEffectiveRole(actor, projectId, userId) {
      policy.authorize(actor.role, "project_membership:read");

      const { project, membership } = await loadTarget(actor, projectId, userId);
      const override = await deps.repository.findProjectMembership(project.id, userId);

      return resolveEffectiveRole(membership.role, override?.role);
    },
  };
}
