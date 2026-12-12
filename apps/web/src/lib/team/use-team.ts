"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PendingInvitation, TeamMember, TeamRole } from "@/lib/api/team";
import type { AuthMembership, Session } from "@/lib/auth/session";

import { ApiError } from "@/lib/api/client";
import {
  fetchInvitations,
  fetchMembers,
  inviteMember,
  removeMember,
  revokeInvitation,
  teamQueryKey,
  updateMemberRole,
} from "@/lib/api/team";
import { getSession } from "@/lib/auth/session";

export interface TeamData {
  session: Session;
  membership: AuthMembership;
  members: TeamMember[];
  invitations: PendingInvitation[];
}

export function isTeamManager(role: TeamRole): boolean {
  return role === "owner" || role === "admin";
}

export function useTeamData() {
  return useQuery<TeamData>({
    queryKey: teamQueryKey,
    queryFn: async () => {
      const session = await getSession();

      if (!session) {
        throw new ApiError({
          type: "about:blank",
          title: "Unauthorized",
          status: 401,
          detail: "Sign in to manage this organization.",
          instance: "/api/v1/auth/me",
          requestId: "client",
          code: "UNAUTHENTICATED",
        });
      }

      const membership = session.memberships[0];

      if (!membership) {
        throw new ApiError({
          type: "about:blank",
          title: "Forbidden",
          status: 403,
          detail: "You do not have an active organization membership.",
          instance: "/api/v1/auth/me",
          requestId: "client",
          code: "NO_ACTIVE_MEMBERSHIP",
        });
      }

      const [members, invitations] = await Promise.all([
        fetchMembers(membership.organizationId),
        isTeamManager(membership.role)
          ? fetchInvitations(membership.organizationId)
          : Promise.resolve([]),
      ]);

      return { session, membership, members, invitations };
    },
  });
}

export function useTeamMutations(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  function invalidate(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: teamQueryKey });
  }

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  const invite = useMutation({
    mutationFn: (input: { email: string; role: TeamRole }) =>
      inviteMember(requireOrganization(), input),
    onSuccess: invalidate,
  });

  const changeRole = useMutation({
    mutationFn: (input: { membershipId: string; role: TeamRole }) =>
      updateMemberRole(requireOrganization(), input.membershipId, input.role),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (membershipId: string) => removeMember(requireOrganization(), membershipId),
    onSuccess: invalidate,
  });

  const revoke = useMutation({
    mutationFn: (invitationId: string) => revokeInvitation(requireOrganization(), invitationId),
    onSuccess: invalidate,
  });

  return { invite, changeRole, remove, revoke };
}
