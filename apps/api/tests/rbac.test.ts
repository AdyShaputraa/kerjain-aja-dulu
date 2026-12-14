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
import {
  assertCanManageProjectOverride,
  createRbacService,
  resolveEffectiveRole,
} from "../src/modules/rbac/rbac.service";

import type { ProjectRbacRepository } from "../src/modules/rbac/rbac.repository";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const actor = { userId: "user-owner", role: "owner" as const, tenant };

function fakeRepository(): ProjectRbacRepository {
  const memberships = new Map<string, "owner" | "admin" | "member" | "viewer">([
    ["user-owner", "owner"],
    ["user-admin", "admin"],
    ["user-member", "member"],
    ["user-viewer", "viewer"],
  ]);
  const overrides = new Map<string, "owner" | "admin" | "member" | "viewer">();

  return {
    findProject: vi.fn(async () => ({ id: "project-1" })),
    findOrganizationMembership: vi.fn(async (_tenant, userId) => {
      const role = memberships.get(userId);

      return role ? { id: `membership-${userId}`, userId, role, status: "active" as const } : null;
    }),
    findProjectMembership: vi.fn(async (_projectId, userId) => {
      const role = overrides.get(userId);

      return role ? { projectId: "project-1", userId, role } : null;
    }),
    upsertProjectMembership: vi.fn(async (projectId, userId, role) => {
      overrides.set(userId, role);

      return { projectId, userId, role };
    }),
    deleteProjectMembership: vi.fn(async (_projectId, userId) => {
      const existed = overrides.delete(userId);

      return existed ? 1 : 0;
    }),
  };
}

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
      admin: RBAC_ACTIONS.filter(
        (action) => action !== "organization:update" && !action.startsWith("sso:"),
      ),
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
        "custom_field:read",
        "custom_field:write",
      ],
      viewer: [
        "organization:read",
        "membership:read",
        "invitation:read",
        "project:read",
        "project_membership:read",
        "content:read",
        "custom_field:read",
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

describe("project role overrides", () => {
  it("lets owners and admins bypass project overrides", () => {
    expect(resolveEffectiveRole("owner", "viewer")).toEqual({
      role: "owner",
      source: "admin_bypass",
    });
    expect(resolveEffectiveRole("admin", "viewer")).toEqual({
      role: "admin",
      source: "admin_bypass",
    });
  });

  it("applies demoting overrides for members and viewers", () => {
    expect(resolveEffectiveRole("member", "viewer")).toEqual({
      role: "viewer",
      source: "project_override",
    });
    expect(resolveEffectiveRole("viewer", "viewer")).toEqual({
      role: "viewer",
      source: "project_override",
    });
  });

  it("fails closed when an override would promote a member", () => {
    expect(resolveEffectiveRole("viewer", "admin")).toEqual({
      role: "viewer",
      source: "organization",
    });
    expect(resolveEffectiveRole("member", null)).toEqual({
      role: "member",
      source: "organization",
    });
  });

  it("rejects escalation and overrides for owners and admins", () => {
    expect(() => assertCanManageProjectOverride("admin", "viewer", "admin")).toThrowError(AppError);
    expect(() => assertCanManageProjectOverride("admin", "member", "admin")).toThrowError(AppError);
    expect(() => assertCanManageProjectOverride("admin", "admin", "viewer")).toThrowError(AppError);
    expect(() => assertCanManageProjectOverride("member", "viewer", "viewer")).toThrowError(
      AppError,
    );
    expect(() => assertCanManageProjectOverride("owner", "viewer", "viewer")).not.toThrow();
  });

  it("sets, resolves, and removes project overrides through the service", async () => {
    const repository = fakeRepository();
    const logger = { info: vi.fn() };
    const service = createRbacService({ repository, logger });
    const adminActor = { userId: "user-admin", role: "admin" as const, tenant };

    const assignment = await service.setProjectRole(
      adminActor,
      "project-1",
      "user-member",
      "viewer",
    );

    expect(assignment).toMatchObject({ role: "viewer", effectiveRole: "viewer" });
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "project_membership.role_changed" }),
      expect.any(String),
    );

    await expect(service.getEffectiveRole(adminActor, "project-1", "user-member")).resolves.toEqual(
      { role: "viewer", source: "project_override" },
    );

    const removed = await service.removeProjectRole(adminActor, "project-1", "user-member");

    expect(removed.effectiveRole).toBe("member");
    expect(repository.deleteProjectMembership).toHaveBeenCalledWith("project-1", "user-member");
  });

  it("returns 404 when the project or member is outside the tenant", async () => {
    const repository = fakeRepository();
    vi.mocked(repository.findProject).mockResolvedValueOnce(null);
    const service = createRbacService({ repository });

    await expect(
      service.setProjectRole(actor, "project-foreign", "user-member", "viewer"),
    ).rejects.toMatchObject({ status: 404 });

    vi.mocked(repository.findOrganizationMembership).mockResolvedValueOnce(null);
    await expect(
      service.setProjectRole(actor, "project-1", "user-foreign", "viewer"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("rejects inactive members and non-managers", async () => {
    const repository = fakeRepository();
    vi.mocked(repository.findOrganizationMembership).mockResolvedValueOnce({
      id: "membership-invited",
      userId: "user-member",
      role: "member",
      status: "invited",
    });
    const service = createRbacService({ repository });

    await expect(
      service.setProjectRole(actor, "project-1", "user-member", "viewer"),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      service.setProjectRole(
        { userId: "user-member", role: "member", tenant },
        "project-1",
        "user-viewer",
        "viewer",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
});
