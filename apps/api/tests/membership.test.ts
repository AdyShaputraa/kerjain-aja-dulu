import { describe, expect, it } from "vitest";

import {
  assertCanAssignRole,
  assertCanReduceOwnerCount,
  roleRank,
} from "../src/modules/memberships/membership.service";

describe("membership service", () => {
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

  it("prevents removing the last active owner", () => {
    expect(() => assertCanReduceOwnerCount("owner", "admin", 1)).toThrow();
    expect(() => assertCanReduceOwnerCount("owner", "admin", 2)).not.toThrow();
    expect(() => assertCanReduceOwnerCount("admin", "member", 1)).not.toThrow();
    expect(() => assertCanReduceOwnerCount("owner", "owner", 1)).not.toThrow();
  });
});
