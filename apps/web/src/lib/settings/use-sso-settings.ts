"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fetchSsoConfig,
  testSsoConnection,
  updateSsoConfig,
  type SsoConfig,
  type UpdateSsoConfigInput,
} from "@/lib/api/sso";
import { workspaceKeys } from "@/lib/api/workspace";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useSsoSettings() {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const role = sessionQuery.data?.membership.role;
  const query = useQuery({
    queryKey: workspaceKeys.sso,
    queryFn: () => fetchSsoConfig(organizationId ?? ""),
    enabled: Boolean(organizationId) && role === "owner",
    retry: false,
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    role,
    config: query.data,
    isLoading: sessionQuery.isLoading || (role === "owner" && query.isLoading),
    isError: role === "owner" && query.isError,
    error: query.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await query.refetch();
      }
    },
  };
}

export function useSsoSettingsMutations() {
  const queryClient = useQueryClient();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function applyConfig(config: SsoConfig): void {
    queryClient.setQueryData(workspaceKeys.sso, config);
  }

  return {
    update: useMutation({
      mutationFn: (input: UpdateSsoConfigInput) => updateSsoConfig(requireOrganization(), input),
      onSuccess: applyConfig,
    }),
    test: useMutation({
      mutationFn: () => testSsoConnection(requireOrganization()),
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.sso });
      },
    }),
  };
}
