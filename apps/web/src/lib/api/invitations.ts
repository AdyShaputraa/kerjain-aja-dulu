import { apiRequest } from "./client";

export type InvitationRole = "owner" | "admin" | "member" | "viewer";

export interface InvitationDetails {
  email: string;
  role: InvitationRole;
  organizationName: string;
  organizationSlug: string;
  expiresAt: string;
  status: "pending";
  hasAccount: boolean;
}

export interface AcceptInvitationResult {
  status: "accepted";
  organizationId: string;
  membershipId: string;
  role: InvitationRole;
  email: string;
}

export function fetchInvitationDetails(token: string): Promise<InvitationDetails> {
  return apiRequest<InvitationDetails>(`/api/v1/invitations/${encodeURIComponent(token)}`);
}

export function acceptInvitation(
  token: string,
  input: { name?: string; password?: string },
  accessToken?: string | null,
): Promise<AcceptInvitationResult> {
  return apiRequest<AcceptInvitationResult>(
    `/api/v1/invitations/${encodeURIComponent(token)}/accept`,
    {
      method: "POST",
      body: input,
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
    },
  );
}
