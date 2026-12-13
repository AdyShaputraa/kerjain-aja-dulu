import { apiRequest } from "@/lib/api/client";
import { authenticatedRequest } from "@/lib/api/workspace";

export type DataExportStatus = "queued" | "processing" | "ready" | "failed";

export interface DataExport {
  id: string;
  status: DataExportStatus;
  error: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AccountDeletion {
  id: string;
  status: "pending" | "completed" | "cancelled";
  requestedAt: string;
  scheduledFor: string;
  reason: string | null;
}

export interface Retention {
  activityDays: number;
  notificationDays: number;
  exportHours: number;
  updatedAt: string;
}

export function fetchDataExports(organizationId: string): Promise<DataExport[]> {
  return authenticatedRequest<{ exports: DataExport[] }>(
    organizationId,
    "/api/v1/privacy/exports",
  ).then((response) => response.exports);
}

export function requestDataExport(organizationId: string): Promise<DataExport> {
  return authenticatedRequest<{ export: DataExport }>(organizationId, "/api/v1/privacy/exports", {
    method: "POST",
  }).then((response) => response.export);
}

export function downloadDataExport(
  organizationId: string,
  exportId: string,
): Promise<{ url: string; expiresAt: string }> {
  return authenticatedRequest<{ url: string; expiresAt: string }>(
    organizationId,
    `/api/v1/privacy/exports/${exportId}/download`,
  );
}

export function fetchAccountDeletion(organizationId: string): Promise<AccountDeletion | null> {
  return authenticatedRequest<{ deletion: AccountDeletion | null }>(
    organizationId,
    "/api/v1/privacy/account-deletion",
  ).then((response) => response.deletion);
}

export function requestAccountDeletion(
  organizationId: string,
  input: { password?: string; code?: string; reason?: string },
): Promise<AccountDeletion> {
  return authenticatedRequest<{ deletion: AccountDeletion }>(
    organizationId,
    "/api/v1/privacy/account-deletion",
    { method: "POST", body: input },
  ).then((response) => response.deletion);
}

export function cancelAccountDeletion(organizationId: string): Promise<AccountDeletion> {
  return authenticatedRequest<{ deletion: AccountDeletion }>(
    organizationId,
    "/api/v1/privacy/account-deletion",
    { method: "DELETE" },
  ).then((response) => response.deletion);
}

export function cancelAccountDeletionWithCredentials(input: {
  email: string;
  password: string;
}): Promise<AccountDeletion> {
  return apiRequest<{ deletion: AccountDeletion }>("/api/v1/privacy/account-deletion/cancel", {
    method: "POST",
    body: input,
  }).then((response) => response.deletion);
}

export function fetchRetention(organizationId: string): Promise<Retention> {
  return authenticatedRequest<{ retention: Retention }>(
    organizationId,
    "/api/v1/organizations/current/retention",
  ).then((response) => response.retention);
}

export function updateRetention(
  organizationId: string,
  input: Partial<Pick<Retention, "activityDays" | "notificationDays" | "exportHours">>,
): Promise<Retention> {
  return authenticatedRequest<{ retention: Retention }>(
    organizationId,
    "/api/v1/organizations/current/retention",
    { method: "PATCH", body: input },
  ).then((response) => response.retention);
}

export const privacyKeys = {
  exports: (organizationId: string) => ["privacy", "exports", organizationId] as const,
  deletion: (organizationId: string) => ["privacy", "deletion", organizationId] as const,
  retention: (organizationId: string) => ["privacy", "retention", organizationId] as const,
};
