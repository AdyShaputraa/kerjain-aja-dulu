import { describe, expect, it, vi } from "vitest";

import {
  assertCanAssignRole,
  assertCanManageTarget,
  assertCanRemoveMember,
  createMembershipService,
  roleRank,
} from "../src/modules/memberships/membership.service";

import type {
  MembershipMemberRecord,
  MembershipServiceRepository,
} from "../src/modules/memberships/membership.repository";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const ownerContext = {
  userId: "user-owner",
  membershipId: "membership-owner",
  organizationId: tenant.organizationId,
  role: "owner" as const,
  tenant,
};

function member(
  id: string,
  role: MembershipMemberRecord["role"],
  createdAt = new Date("2026-01-01T00:00:00Z"),
): MembershipMemberRecord {
  return {
    id,
    userId: `user-${id}`,
    email: `${id}@example.com`,
    name: id,
    role,
    status: "active",
    createdAt,
  };
}

function fakeRepository(members: MembershipMemberRecord[]): MembershipServiceRepository {
  return {
    listMembers: vi.fn(async () => [...members]),
    findMemberById: vi.fn(async (_tenant, id) => members.find((entry) => entry.id === id) ?? null),
    countActiveOwners: vi.fn(async () => members.filter((entry) => entry.role === "owner").length),
    updateRole: vi.fn(async (_tenant, id, role) => {
      const target = members.find((entry) => entry.id === id);

      if (!target) {
        return 0;
      }

      target.role = role;

      return 1;
    }),
    deleteMember: vi.fn(async (_tenant, id) => {
      const index = members.findIndex((entry) => entry.id === id);

      if (index === -1) {
        return 0;
      }

      members.splice(index, 1);

      return 1;
    }),
  };
}

describe("membership guards", () => {
  it("ranks organization roles", () => {
    expect(roleRank("owner")).toBeGreaterThan(roleRank("admin"));
    expect(roleRank("admin")).toBeGreaterThan(roleRank("member"));
    expect(roleRank("member")).toBeGreaterThan(roleRank("viewer"));
  });

  it("allows only owners to assign every role", () => {
    expect(() => assertCanAssignRole("owner", "owner")).not.toThrow();
    expect(() => assertCanAssignRole("owner", "admin")).not.toThrow();
    expect(() => assertCanAssignRole("owner", "member")).not.toThrow();
    expect(() => assertCanAssignRole("owner", "viewer")).not.toThrow();
  });

  it("allows admins to assign member and viewer only", () => {
    expect(() => assertCanAssignRole("admin", "member")).not.toThrow();
    expect(() => assertCanAssignRole("admin", "viewer")).not.toThrow();
    expect(() => assertCanAssignRole("admin", "admin")).toThrow();
    expect(() => assertCanAssignRole("admin", "owner")).toThrow();
  });

  it("blocks members and viewers from assigning roles", () => {
    expect(() => assertCanAssignRole("member", "viewer")).toThrow();
    expect(() => assertCanAssignRole("viewer", "viewer")).toThrow();
  });

  it("prevents managing owners and admins as an admin", () => {
    expect(() => assertCanManageTarget("owner", "owner")).not.toThrow();
    expect(() => assertCanManageTarget("admin", "member")).not.toThrow();
    expect(() => assertCanManageTarget("admin", "viewer")).not.toThrow();
    expect(() => assertCanManageTarget("admin", "admin")).toThrow();
    expect(() => assertCanManageTarget("admin", "owner")).toThrow();
    expect(() => assertCanManageTarget("member", "viewer")).toThrow();
  });

  it("prevents removing the last active owner", () => {
    expect(() => assertCanRemoveMember("owner", 1)).toThrow();
    expect(() => assertCanRemoveMember("owner", 2)).not.toThrow();
    expect(() => assertCanRemoveMember("admin", 1)).not.toThrow();
  });
});

describe("membership service", () => {
  it("lists members by role rank and creation time", async () => {
    const repository = fakeRepository([
      member("viewer", "viewer"),
      member("member", "member"),
      member("admin", "admin"),
      member("owner", "owner"),
    ]);
    const service = createMembershipService({ repository });
    const result = await service.list(ownerContext);

    expect(result.map((entry) => entry.role)).toEqual(["owner", "admin", "member", "viewer"]);
  });

  it("blocks members from listing management data", async () => {
    const repository = fakeRepository([member("member", "member")]);
    const service = createMembershipService({ repository });

    await expect(
      service.list({ ...ownerContext, role: "superadmin" as never }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("updates a member role and logs the event", async () => {
    const repository = fakeRepository([member("owner", "owner"), member("member", "member")]);
    const logger = { info: vi.fn() };
    const service = createMembershipService({ repository, logger });

    const updated = await service.updateRole(
      { ...ownerContext, role: "admin" },
      "member",
      "viewer",
    );

    expect(updated.role).toBe("viewer");
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "membership.role_changed", role: "viewer" }),
      expect.any(String),
    );
  });

  it("blocks admins from changing admins or owners", async () => {
    const repository = fakeRepository([member("owner", "owner"), member("admin", "admin")]);
    const service = createMembershipService({ repository });

    await expect(
      service.updateRole({ ...ownerContext, role: "admin" }, "owner", "viewer"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.updateRole({ ...ownerContext, role: "admin" }, "admin", "viewer"),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("blocks demoting the last active owner", async () => {
    const repository = fakeRepository([member("owner", "owner")]);
    const service = createMembershipService({ repository });

    await expect(service.updateRole(ownerContext, "owner", "admin")).rejects.toMatchObject({
      status: 409,
      code: "LAST_OWNER",
    });
  });

  it("returns 404 for unknown or foreign memberships", async () => {
    const repository = fakeRepository([member("member", "member")]);
    const service = createMembershipService({ repository });

    await expect(service.updateRole(ownerContext, "foreign", "viewer")).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.remove(ownerContext, "foreign")).rejects.toMatchObject({ status: 404 });
  });

  it("returns 404 when the repository update loses a race", async () => {
    const repository = fakeRepository([member("member", "member")]);
    vi.mocked(repository.updateRole).mockResolvedValueOnce(0);
    const service = createMembershipService({ repository });

    await expect(service.updateRole(ownerContext, "member", "viewer")).rejects.toMatchObject({
      status: 404,
    });
  });

  it("removes a member and logs the event", async () => {
    const repository = fakeRepository([member("owner", "owner"), member("member", "member")]);
    const logger = { info: vi.fn() };
    const service = createMembershipService({ repository, logger });

    await service.remove(ownerContext, "member");

    expect(repository.deleteMember).toHaveBeenCalledWith(tenant, "member");
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "membership.removed" }),
      expect.any(String),
    );
  });

  it("returns 404 when the repository delete loses a race", async () => {
    const repository = fakeRepository([member("member", "member")]);
    vi.mocked(repository.deleteMember).mockResolvedValueOnce(0);
    const service = createMembershipService({ repository });

    await expect(service.remove(ownerContext, "member")).rejects.toMatchObject({ status: 404 });
  });

  it("blocks viewers and members from managing members", async () => {
    const repository = fakeRepository([member("member", "member")]);
    const service = createMembershipService({ repository });

    await expect(
      service.updateRole({ ...ownerContext, role: "member" }, "member", "viewer"),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.remove({ ...ownerContext, role: "viewer" }, "member"),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("blocks removing the last owner", async () => {
    const repository = fakeRepository([member("owner", "owner")]);
    const service = createMembershipService({ repository });

    await expect(service.remove(ownerContext, "owner")).rejects.toMatchObject({
      status: 409,
      code: "LAST_OWNER",
    });
  });
});
