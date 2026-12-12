"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fetchOrganization,
  updateOrganization,
  type UpdateOrganizationInput,
} from "@/lib/api/organization";
import {
  fetchUserProfile,
  updateUserPreferences,
  updateUserProfile,
  type UpdateUserPreferencesInput,
  type UpdateUserProfileInput,
  type UserProfile,
} from "@/lib/api/users";
import { workspaceKeys } from "@/lib/api/workspace";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useUserProfile() {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.userProfile(),
    queryFn: () => fetchUserProfile(organizationId ?? ""),
    enabled: Boolean(organizationId),
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    profile: query.data,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && query.isLoading),
    isError: sessionQuery.isError || query.isError,
    error: sessionQuery.error ?? query.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await query.refetch();
      }
    },
  };
}

export function useUserSettingsMutations() {
  const queryClient = useQueryClient();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function applyProfile(profile: UserProfile): void {
    queryClient.setQueryData(workspaceKeys.userProfile(), profile);
    void queryClient.invalidateQueries({ queryKey: workspaceKeys.session });
  }

  const updateProfile = useMutation({
    mutationFn: (input: UpdateUserProfileInput) => updateUserProfile(requireOrganization(), input),
    onSuccess: applyProfile,
  });

  const updatePreferences = useMutation({
    mutationFn: (input: UpdateUserPreferencesInput) =>
      updateUserPreferences(requireOrganization(), input),
    onSuccess: applyProfile,
  });

  return { updateProfile, updatePreferences };
}

export function useOrganizationSettings() {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.organization(),
    queryFn: () => fetchOrganization(organizationId ?? ""),
    enabled: Boolean(organizationId),
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    organization: query.data,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && query.isLoading),
    isError: sessionQuery.isError || query.isError,
    error: sessionQuery.error ?? query.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await query.refetch();
      }
    },
  };
}

export function useOrganizationSettingsMutations() {
  const queryClient = useQueryClient();
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  return {
    updateOrganization: useMutation({
      mutationFn: (input: UpdateOrganizationInput) =>
        updateOrganization(requireOrganization(), input),
      onSuccess: (organization) => {
        queryClient.setQueryData(workspaceKeys.organization(), organization);
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.session });
      },
    }),
  };
}
