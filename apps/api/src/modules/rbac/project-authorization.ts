import { requireTenantResource } from "../tenancy/tenant-context.js";

import { resolveEffectiveRole, type EffectiveRole } from "./rbac.service.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { OrganizationRole, RbacAction, RbacPolicy } from "./rbac.policy.js";
import type { ProjectRbacRepository } from "./rbac.repository.js";

export interface ProjectAuthorizationActor {
  userId: string;
  role: OrganizationRole;
  tenant: TenantContext;
}

export interface ProjectAuthorization {
  projectId: string;
  effective: EffectiveRole;
}

export interface ProjectAuthorizerDeps {
  repository: ProjectRbacRepository;
  policy: RbacPolicy;
}

export interface ProjectAuthorizer {
  resolve(actor: ProjectAuthorizationActor, projectId: string): Promise<ProjectAuthorization>;
  authorize(
    actor: ProjectAuthorizationActor,
    projectId: string,
    action: RbacAction,
  ): Promise<ProjectAuthorization>;
}

export function createProjectAuthorizer(deps: ProjectAuthorizerDeps): ProjectAuthorizer {
  async function resolve(
    actor: ProjectAuthorizationActor,
    projectId: string,
  ): Promise<ProjectAuthorization> {
    const project = requireTenantResource(
      await deps.repository.findProject(actor.tenant, projectId),
    );
    const override = await deps.repository.findProjectMembership(project.id, actor.userId);
    const effective = resolveEffectiveRole(actor.role, override?.role);

    return { projectId: project.id, effective };
  }

  return {
    resolve,

    async authorize(actor, projectId, action) {
      const authorization = await resolve(actor, projectId);

      deps.policy.authorize(authorization.effective.role, action);

      return authorization;
    },
  };
}
