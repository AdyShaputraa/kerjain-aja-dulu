import { AppError } from "../../lib/app-error.js";

import type { Logger } from "pino";

export const ORGANIZATION_ROLES = ["owner", "admin", "member", "viewer"] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

const ROLE_RANK: Record<OrganizationRole, number> = {
  owner: 4,
  admin: 3,
  member: 2,
  viewer: 1,
};

export const RBAC_ACTIONS = [
  "organization:read",
  "organization:update",
  "membership:read",
  "membership:invite",
  "membership:update_role",
  "membership:remove",
  "invitation:read",
  "invitation:revoke",
  "project:read",
  "project:create",
  "project:update",
  "project:delete",
  "project_membership:read",
  "project_membership:manage",
  "content:read",
  "content:create",
  "content:update",
  "content:delete",
  "custom_field:read",
  "custom_field:write",
  "custom_field:manage",
  "sso:read",
  "sso:manage",
] as const;

export type RbacAction = (typeof RBAC_ACTIONS)[number];

const READ_ACTIONS: readonly RbacAction[] = [
  "organization:read",
  "membership:read",
  "invitation:read",
  "project:read",
  "project_membership:read",
  "content:read",
  "custom_field:read",
];

const MEMBER_ACTIONS: readonly RbacAction[] = [
  "project:create",
  "project:update",
  "content:create",
  "content:update",
  "content:delete",
  "custom_field:write",
];

const ADMIN_ACTIONS: readonly RbacAction[] = [
  "membership:invite",
  "membership:update_role",
  "membership:remove",
  "invitation:revoke",
  "project:delete",
  "project_membership:manage",
  "custom_field:manage",
];

const OWNER_ACTIONS: readonly RbacAction[] = ["organization:update", "sso:read", "sso:manage"];

const PERMISSION_MATRIX: Record<OrganizationRole, ReadonlySet<RbacAction>> = {
  viewer: new Set([...READ_ACTIONS]),
  member: new Set([...READ_ACTIONS, ...MEMBER_ACTIONS]),
  admin: new Set([...READ_ACTIONS, ...MEMBER_ACTIONS, ...ADMIN_ACTIONS]),
  owner: new Set([...READ_ACTIONS, ...MEMBER_ACTIONS, ...ADMIN_ACTIONS, ...OWNER_ACTIONS]),
};

export function isOrganizationRole(value: unknown): value is OrganizationRole {
  return typeof value === "string" && (ORGANIZATION_ROLES as readonly string[]).includes(value);
}

export function isRbacAction(value: unknown): value is RbacAction {
  return typeof value === "string" && (RBAC_ACTIONS as readonly string[]).includes(value);
}

export function organizationRoleRank(role: OrganizationRole): number {
  return ROLE_RANK[role];
}

export function permissionsFor(role: OrganizationRole): ReadonlySet<RbacAction> {
  return PERMISSION_MATRIX[role];
}

export function can(role: string, action: string): boolean {
  if (!isOrganizationRole(role) || !isRbacAction(action)) {
    return false;
  }

  return PERMISSION_MATRIX[role].has(action);
}

export interface RbacPolicy {
  can(role: string, action: string): boolean;
  authorize(role: string, action: string): void;
  requireOrgRole(role: string, allowedRoles: readonly OrganizationRole[]): void;
}

export interface RbacPolicyOptions {
  logger?: Pick<Logger, "warn">;
}

const forbiddenError = (): AppError =>
  new AppError(403, "Forbidden", "You do not have permission to perform this action.", {
    code: "FORBIDDEN",
  });

export function createRbacPolicy(options: RbacPolicyOptions = {}): RbacPolicy {
  const logger = options.logger;

  function deny(role: string, action: string, reason: "forbidden" | "unknown_action"): never {
    if (reason === "unknown_action") {
      logger?.warn(
        { event: "rbac.unknown_action", action, role },
        "Denied an action that is not part of the permission matrix",
      );
    } else {
      logger?.warn(
        { event: "rbac.denied", action, role },
        "Denied an action that the organization role does not permit",
      );
    }

    throw forbiddenError();
  }

  return {
    can,

    authorize(role: string, action: string): void {
      if (!isOrganizationRole(role) || !isRbacAction(action)) {
        deny(role, action, "unknown_action");

        return;
      }

      if (!PERMISSION_MATRIX[role].has(action)) {
        deny(role, action, "forbidden");
      }
    },

    requireOrgRole(role: string, allowedRoles: readonly OrganizationRole[]): void {
      if (!isOrganizationRole(role) || !allowedRoles.includes(role)) {
        deny(role, "membership:read", "forbidden");
      }
    },
  };
}
