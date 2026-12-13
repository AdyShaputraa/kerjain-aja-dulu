"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  cancelAccountDeletion,
  downloadDataExport,
  fetchAccountDeletion,
  fetchDataExports,
  fetchRetention,
  privacyKeys,
  requestAccountDeletion,
  requestDataExport,
  updateRetention,
  type Retention,
} from "@/lib/api/privacy";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

function useOrganizationId(): string | undefined {
  const session = useWorkspaceSession();

  return session.data?.membership.organizationId;
}

export function usePrivacyExports() {
  const organizationId = useOrganizationId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: privacyKeys.exports(organizationId ?? ""),
    queryFn: () => fetchDataExports(organizationId ?? ""),
    enabled: Boolean(organizationId),
    refetchInterval: (current) =>
      (current.state.data ?? []).some(
        (entry) => entry.status === "queued" || entry.status === "processing",
      )
        ? 3_000
        : false,
  });

  return {
    exports: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    request: useMutation({
      mutationFn: () => requestDataExport(organizationId ?? ""),
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: privacyKeys.exports(organizationId ?? "") }),
    }),
    download: useMutation({
      mutationFn: (exportId: string) => downloadDataExport(organizationId ?? "", exportId),
      onSuccess: (result) => {
        window.open(result.url, "_blank", "noopener,noreferrer");
      },
    }),
  };
}

export function useAccountDeletion() {
  const organizationId = useOrganizationId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: privacyKeys.deletion(organizationId ?? ""),
    queryFn: () => fetchAccountDeletion(organizationId ?? ""),
    enabled: Boolean(organizationId),
  });

  return {
    deletion: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    request: useMutation({
      mutationFn: (input: { password?: string; code?: string; reason?: string }) =>
        requestAccountDeletion(organizationId ?? "", input),
      onSuccess: (deletion) => {
        queryClient.setQueryData(privacyKeys.deletion(organizationId ?? ""), deletion);
        void queryClient.invalidateQueries({
          queryKey: privacyKeys.deletion(organizationId ?? ""),
        });
      },
    }),
    cancel: useMutation({
      mutationFn: () => cancelAccountDeletion(organizationId ?? ""),
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: privacyKeys.deletion(organizationId ?? "") }),
    }),
  };
}

export function useRetention(enabled = true) {
  const organizationId = useOrganizationId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: privacyKeys.retention(organizationId ?? ""),
    queryFn: () => fetchRetention(organizationId ?? ""),
    enabled: Boolean(organizationId) && enabled,
  });

  return {
    retention: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    update: useMutation({
      mutationFn: (
        input: Partial<Pick<Retention, "activityDays" | "notificationDays" | "exportHours">>,
      ) => updateRetention(organizationId ?? "", input),
      onSuccess: (retention) => {
        queryClient.setQueryData(privacyKeys.retention(organizationId ?? ""), retention);
      },
    }),
  };
}
