import { apiRequest, ApiError } from "./client";

import type { ApiRequestOptions } from "./client";

import { getAccessToken } from "@/lib/auth/session";

export type TeamRole = "owner" | "admin" | "member" | "viewer";

export interface TeamMember {
  id: string;
  userId: string;
  email: string;
  name: string | null;
  role: TeamRole;
  status: "active" | "invited" | "suspended";
  createdAt: string;
}

export interface PendingInvitation {
  id: string;
  email: string;
  role: TeamRole;
  expiresAt: string;
  createdAt: string;
}

interface MemberListResponse {
  members: TeamMember[];
}

interface InvitationListResponse {
  invitations: PendingInvitation[];
}

interface InvitationResponse {
  invitation: PendingInvitation;
}

export const teamQueryKey = ["team"] as const;

const unauthorizedError = (): ApiError =>
  new ApiError({
    type: "about:blank",
    title: "Unauthorized",
    status: 401,
    detail: "Sign in to manage this organization.",
    instance: "/api/v1/organizations/current/members",
    requestId: "client",
    code: "UNAUTHENTICATED",
  });

async function authenticatedRequest<T>(
  organizationId: string,
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const accessToken = getAccessToken();

  if (!accessToken) {
    throw unauthorizedError();
  }

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${accessToken}`);
  headers.set("X-Organization-Id", organizationId);

  return apiRequest<T>(path, { ...options, headers });
}

export function fetchMembers(organizationId: string): Promise<TeamMember[]> {
  return authenticatedRequest<MemberListResponse>(
    organizationId,
    "/api/v1/organizations/current/members",
  ).then((response) => response.members);
}

export function fetchInvitations(organizationId: string): Promise<PendingInvitation[]> {
  return authenticatedRequest<InvitationListResponse>(
    organizationId,
    "/api/v1/organizations/current/invitations",
  ).then((response) => response.invitations);
}

export function inviteMember(
  organizationId: string,
  input: { email: string; role: TeamRole },
): Promise<PendingInvitation> {
  return authenticatedRequest<InvitationResponse>(
    organizationId,
    "/api/v1/organizations/current/invitations",
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.invitation);
}

export function updateMemberRole(
  organizationId: string,
  membershipId: string,
  role: TeamRole,
): Promise<TeamMember> {
  return authenticatedRequest<{ member: TeamMember }>(
    organizationId,
    `/api/v1/organizations/current/members/${membershipId}`,
    {
      method: "PATCH",
      body: { role },
    },
  ).then((response) => response.member);
}

export function removeMember(organizationId: string, membershipId: string): Promise<void> {
  return authenticatedRequest<void>(
    organizationId,
    `/api/v1/organizations/current/members/${membershipId}`,
    { method: "DELETE" },
  );
}

export function revokeInvitation(organizationId: string, invitationId: string): Promise<void> {
  return authenticatedRequest<void>(
    organizationId,
    `/api/v1/organizations/current/invitations/${invitationId}`,
    { method: "DELETE" },
  );
}
