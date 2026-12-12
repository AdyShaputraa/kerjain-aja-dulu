import { createRbacPolicy, type OrganizationRole, type RbacPolicy } from "../rbac/rbac.policy.js";
import { resolveEffectiveRole } from "../rbac/rbac.service.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { ProjectAccessMember } from "../../lib/contracts/projects.js";
import type { RbacService } from "../rbac/rbac.service.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  ProjectAccessMemberRecord,
  ProjectAccessRepository,
  ProjectOverrideRecord,
} from "./project-access.repository.js";

export interface ProjectAccessServiceDeps {
  repository: ProjectAccessRepository;
  rbac: RbacService;
  policy?: RbacPolicy;
}

export interface ProjectAccessService {
  list(context: AuthContext, projectId: string): Promise<ProjectAccessMember[]>;
  set(
    context: AuthContext,
    projectId: string,
    userId: string,
    role: OrganizationRole,
  ): Promise<ProjectAccessMember>;
  remove(context: AuthContext, projectId: string, userId: string): Promise<void>;
}

function accessMember(
  member: ProjectAccessMemberRecord,
  override: ProjectOverrideRecord | undefined,
): ProjectAccessMember {
  const effective = resolveEffectiveRole(member.organizationRole, override?.role);

  return {
    userId: member.userId,
    email: member.email,
    name: member.name,
    organizationRole: member.organizationRole,
    overrideRole: override?.role ?? null,
    effectiveRole: effective.role,
    source: effective.source,
  };
}

export function createProjectAccessService(deps: ProjectAccessServiceDeps): ProjectAccessService {
  const policy = deps.policy ?? createRbacPolicy();

  async function requireProject(context: AuthContext, projectId: string): Promise<string> {
    return requireTenantResource(await deps.repository.findProject(context.tenant, projectId)).id;
  }

  return {
    async list(context, projectId) {
      policy.authorize(context.role, "project_membership:read");

      const project = await requireProject(context, projectId);
      const [members, overrides] = await Promise.all([
        deps.repository.listMembers(context.tenant),
        deps.repository.listOverrides(project),
      ]);
      const overridesByUser = new Map(overrides.map((override) => [override.userId, override]));

      return members.map((member) => accessMember(member, overridesByUser.get(member.userId)));
    },

    async set(context, projectId, userId, role) {
      policy.authorize(context.role, "project_membership:manage");

      const member = requireTenantResource(
        await deps.repository.findMember(context.tenant, userId),
      );

      await deps.rbac.setProjectRole(
        { userId: context.userId, role: context.role, tenant: context.tenant },
        projectId,
        member.userId,
        role,
      );

      return accessMember(member, { userId: member.userId, role });
    },

    async remove(context, projectId, userId) {
      policy.authorize(context.role, "project_membership:manage");

      await deps.rbac.removeProjectRole(
        { userId: context.userId, role: context.role, tenant: context.tenant },
        projectId,
        userId,
      );
    },
  };
}
