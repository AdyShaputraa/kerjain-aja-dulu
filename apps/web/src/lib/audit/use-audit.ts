"use client";

import { useQuery } from "@tanstack/react-query";

import { auditKeys, fetchAuditLogs, type AuditLogQuery } from "@/lib/api/audit";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useAuditLogs(query: AuditLogQuery) {
  const session = useWorkspaceSession();
  const membership = session.data?.membership;
  const organizationId = membership?.organizationId;
  const enabled =
    Boolean(organizationId) && (membership?.role === "owner" || membership?.role === "admin");
  const key = JSON.stringify(query);
  const result = useQuery({
    queryKey: auditKeys.list(key),
    queryFn: () => fetchAuditLogs(organizationId ?? "", query),
    enabled,
  });

  return {
    membership,
    logs: result.data?.logs ?? [],
    nextCursor: result.data?.nextCursor ?? null,
    isLoading: session.isLoading || (enabled && result.isLoading),
    isError: session.isError || result.isError,
    refetch: result.refetch,
  };
}
