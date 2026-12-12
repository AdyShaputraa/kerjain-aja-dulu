import { authenticatedRequest } from "@/lib/api/workspace";

export interface WorkspaceOrganization {
  id: string;
  name: string;
  slug: string;
  allowedEmailDomains: string[];
  defaultRole: "admin" | "member" | "viewer" | "owner";
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateOrganizationInput {
  name?: string;
  allowedEmailDomains?: string[];
  defaultRole?: "admin" | "member" | "viewer";
}

export function fetchOrganization(organizationId: string): Promise<WorkspaceOrganization> {
  return authenticatedRequest<{ organization: WorkspaceOrganization }>(
    organizationId,
    "/api/v1/organizations/current",
  ).then((response) => response.organization);
}

export function updateOrganization(
  organizationId: string,
  input: UpdateOrganizationInput,
): Promise<WorkspaceOrganization> {
  return authenticatedRequest<{ organization: WorkspaceOrganization }>(
    organizationId,
    "/api/v1/organizations/current",
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.organization);
}
