import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createProjectAccessService } from "../src/modules/project-access/project-access.service";

import type { ProjectAccessRepository } from "../src/modules/project-access/project-access.repository";
import type { RbacService } from "../src/modules/rbac/rbac.service";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "owner"): AuthContext {
  return {
    userId: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

const members = [
  {
    userId: "owner",
    email: "owner@example.com",
    name: "Owner",
    organizationRole: "owner" as const,
  },
  {
    userId: "admin",
    email: "admin@example.com",
    name: "Admin",
    organizationRole: "admin" as const,
  },
  {
    userId: "member",
    email: "member@example.com",
    name: "Member",
    organizationRole: "member" as const,
  },
  {
    userId: "viewer",
    email: "viewer@example.com",
    name: "Viewer",
    organizationRole: "viewer" as const,
  },
];

function repository(overrides: Partial<ProjectAccessRepository> = {}): ProjectAccessRepository {
  return {
    findProject: vi.fn(async () => ({ id: projectId })),
    listMembers: vi.fn(async () => members),
    listOverrides: vi.fn(async () => [{ userId: "member", role: "viewer" as const }]),
    findMember: vi.fn(
      async (_tenant, userId) => members.find((member) => member.userId === userId) ?? null,
    ),
    ...overrides,
  };
}

function rbac(overrides: Partial<RbacService> = {}): RbacService {
  return {
    setProjectRole: vi.fn(async (_actor, id, userId, role) => ({
      projectId: id,
      userId,
      role,
      effectiveRole: role,
    })),
    removeProjectRole: vi.fn(async (_actor, id, userId) => ({
      projectId: id,
      userId,
      effectiveRole: "member" as const,
    })),
    getEffectiveRole: vi.fn(),
    ...overrides,
  };
}

describe("project access service", () => {
  it("lists members with overrides and effective roles", async () => {
    const service = createProjectAccessService({ repository: repository(), rbac: rbac() });

    const result = await service.list(context("viewer"), projectId);

    expect(result).toHaveLength(4);
    expect(result.find((member) => member.userId === "member")).toMatchObject({
      organizationRole: "member",
      overrideRole: "viewer",
      effectiveRole: "viewer",
      source: "project_override",
    });
    expect(result.find((member) => member.userId === "admin")).toMatchObject({
      organizationRole: "admin",
      overrideRole: null,
      effectiveRole: "admin",
      source: "admin_bypass",
    });
    expect(result.find((member) => member.userId === "viewer")).toMatchObject({
      organizationRole: "viewer",
      overrideRole: null,
      effectiveRole: "viewer",
      source: "organization",
    });
    expect(JSON.stringify(result)).not.toContain("password");
  });

  it("returns 404 for a project outside the tenant", async () => {
    const service = createProjectAccessService({
      repository: repository({ findProject: vi.fn(async () => null) }),
      rbac: rbac(),
    });

    await expect(service.list(context(), projectId)).rejects.toMatchObject({ status: 404 });
  });

  it("lets owners and admins set a demoting override", async () => {
    const access = repository();
    const roles = rbac();
    const service = createProjectAccessService({ repository: access, rbac: roles });

    const result = await service.set(context("admin"), projectId, "member", "viewer");

    expect(roles.setProjectRole).toHaveBeenCalledWith(
      expect.objectContaining({ userId: context("admin").userId, role: "admin" }),
      projectId,
      "member",
      "viewer",
    );
    expect(result).toMatchObject({
      userId: "member",
      overrideRole: "viewer",
      effectiveRole: "viewer",
      source: "project_override",
    });
  });

  it("returns 404 when the target is not an active member", async () => {
    const service = createProjectAccessService({
      repository: repository({ findMember: vi.fn(async () => null) }),
      rbac: rbac(),
    });

    await expect(service.set(context(), projectId, "ghost", "viewer")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("keeps overrides off owners and admins", async () => {
    const service = createProjectAccessService({
      repository: repository(),
      rbac: rbac({
        setProjectRole: vi.fn(async () => {
          throw new AppError(400, "Bad Request", "Override not applicable.");
        }),
      }),
    });

    await expect(service.set(context(), projectId, "admin", "viewer")).rejects.toMatchObject({
      status: 400,
    });
  });

  it("denies viewers from managing access", async () => {
    const access = repository();
    const roles = rbac();
    const service = createProjectAccessService({ repository: access, rbac: roles });

    await expect(
      service.set(context("viewer"), projectId, "member", "viewer"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(service.remove(context("viewer"), projectId, "member")).rejects.toMatchObject({
      status: 403,
    });
    expect(roles.setProjectRole).not.toHaveBeenCalled();
    expect(roles.removeProjectRole).not.toHaveBeenCalled();
  });

  it("removes an override through the RBAC service", async () => {
    const roles = rbac();
    const service = createProjectAccessService({ repository: repository(), rbac: roles });

    await service.remove(context(), projectId, "member");

    expect(roles.removeProjectRole).toHaveBeenCalledWith(
      expect.objectContaining({ userId: context().userId }),
      projectId,
      "member",
    );
  });
});
