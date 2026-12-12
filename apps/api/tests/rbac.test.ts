import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import {
  RBAC_ACTIONS,
  can,
  createRbacPolicy,
  isRbacAction,
  isOrganizationRole,
  organizationRoleRank,
  permissionsFor,
} from "../src/modules/rbac/rbac.policy";

describe("RBAC policy", () => {
  it("recognizes organization roles and actions", () => {
    expect(isOrganizationRole("owner")).toBe(true);
    expect(isOrganizationRole("member")).toBe(true);
    expect(isOrganizationRole("superadmin")).toBe(false);
    expect(isOrganizationRole(null)).toBe(false);
    expect(isRbacAction("membership:update_role")).toBe(true);
    expect(isRbacAction("unknown:action")).toBe(false);
  });

  it("ranks roles from owner down to viewer", () => {
    expect(organizationRoleRank("owner")).toBeGreaterThan(organizationRoleRank("admin"));
    expect(organizationRoleRank("admin")).toBeGreaterThan(organizationRoleRank("member"));
    expect(organizationRoleRank("member")).toBeGreaterThan(organizationRoleRank("viewer"));
  });

  it("matches the authorization matrix for every action and role", () => {
    const expected: Record<string, string[]> = {
      owner: [...RBAC_ACTIONS],
      admin: RBAC_ACTIONS.filter((action) => action !== "organization:update"),
      member: [
        "organization:read",
        "membership:read",
        "invitation:read",
        "project:read",
        "project:create",
        "project:update",
        "project_membership:read",
        "content:read",
        "content:create",
        "content:update",
        "content:delete",
      ],
      viewer: [
        "organization:read",
        "membership:read",
        "invitation:read",
        "project:read",
        "project_membership:read",
        "content:read",
      ],
    };

    for (const [role, actions] of Object.entries(expected)) {
      for (const action of RBAC_ACTIONS) {
        expect(can(role, action), `${role} ${action}`).toBe(actions.includes(action));
      }
    }
  });

  it("denies unknown roles and unknown actions by default", () => {
    expect(can("superadmin", "organization:read")).toBe(false);
    expect(can("owner", "organization:delete")).toBe(false);
    expect(permissionsFor("viewer").has("content:create")).toBe(false);
  });

  it("logs and rejects unknown actions", () => {
    const logger = { warn: vi.fn() };
    const policy = createRbacPolicy({ logger });

    expect(() => policy.authorize("owner", "cards:publish")).toThrowError(AppError);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "rbac.unknown_action", action: "cards:publish" }),
      expect.any(String),
    );
  });

  it("rejects actions the role does not permit", () => {
    const logger = { warn: vi.fn() };
    const policy = createRbacPolicy({ logger });

    let error: unknown;

    try {
      policy.authorize("viewer", "content:create");
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "rbac.denied", role: "viewer" }),
      expect.any(String),
    );
  });

  it("guards organization role membership", () => {
    const policy = createRbacPolicy();

    expect(() => policy.requireOrgRole("admin", ["owner", "admin"])).not.toThrow();
    expect(() => policy.requireOrgRole("member", ["owner", "admin"])).toThrowError(AppError);
    expect(() => policy.requireOrgRole("unknown", ["owner"])).toThrowError(AppError);
  });
});
