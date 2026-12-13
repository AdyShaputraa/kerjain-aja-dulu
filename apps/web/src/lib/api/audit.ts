import { authenticatedRequest } from "@/lib/api/workspace";

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditLogQuery {
  actor?: string;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
}

export function fetchAuditLogs(
  organizationId: string,
  query: AuditLogQuery = {},
): Promise<{ logs: AuditLog[]; nextCursor: string | null }> {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }

  const suffix = params.toString();

  return authenticatedRequest<{ logs: AuditLog[]; nextCursor: string | null }>(
    organizationId,
    `/api/v1/audit-logs${suffix ? `?${suffix}` : ""}`,
  );
}

export const auditKeys = {
  list: (queryKey: string) => ["audit", "list", queryKey] as const,
};
