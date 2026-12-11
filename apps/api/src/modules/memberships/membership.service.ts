export const MEMBERSHIP_ROLES = ["owner", "admin", "member", "viewer"] as const;

export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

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

  throw new Error("Actor cannot assign the requested organization role.");
}

export function assertCanReduceOwnerCount(
  currentRole: MembershipRole,
  nextRole: MembershipRole,
  activeOwnerCount: number,
): void {
  if (currentRole === "owner" && nextRole !== "owner" && activeOwnerCount <= 1) {
    throw new Error("Cannot remove the last active owner.");
  }
}
