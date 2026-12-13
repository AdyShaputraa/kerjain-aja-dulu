"use client";

import { useQuery } from "@tanstack/react-query";

import {
  fetchBurndown,
  fetchReportSummary,
  fetchReportWorkload,
  fetchThroughput,
  reportKeys,
  type ReportRange,
} from "@/lib/api/reports";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

function useOrganizationId(): string | undefined {
  const session = useWorkspaceSession();

  return session.data?.membership.organizationId;
}

export function useReportSummary(projectId: string, range: ReportRange) {
  const organizationId = useOrganizationId();
  const query = useQuery({
    queryKey: reportKeys.summary(projectId, range.from ?? null, range.to ?? null),
    queryFn: () => fetchReportSummary(organizationId ?? "", projectId, range),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    summary: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useReportWorkload(projectId: string, range: ReportRange) {
  const organizationId = useOrganizationId();
  const query = useQuery({
    queryKey: reportKeys.workload(projectId, range.from ?? null, range.to ?? null),
    queryFn: () => fetchReportWorkload(organizationId ?? "", projectId, range),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    workload: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useBurndown(projectId: string, sprintId: string | null) {
  const organizationId = useOrganizationId();
  const query = useQuery({
    queryKey: reportKeys.burndown(projectId, sprintId ?? ""),
    queryFn: () => fetchBurndown(organizationId ?? "", projectId, sprintId ?? ""),
    enabled: Boolean(organizationId) && projectId.length > 0 && Boolean(sprintId),
  });

  return {
    burndown: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useThroughput(projectId: string) {
  const organizationId = useOrganizationId();
  const query = useQuery({
    queryKey: reportKeys.throughput(projectId),
    queryFn: () => fetchThroughput(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    throughput: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
