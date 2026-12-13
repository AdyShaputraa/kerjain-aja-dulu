"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  CreateCustomFieldInput,
  UpdateCustomFieldInput,
  WorkspaceCustomField,
} from "@/lib/api/workspace";

import {
  createCustomField as createCustomFieldRequest,
  deleteCustomField as deleteCustomFieldRequest,
  fetchProjectCustomFields,
  updateCustomField as updateCustomFieldRequest,
  workspaceKeys,
} from "@/lib/api/workspace";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useProjectCustomFields(projectId: string) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.projectCustomFields(projectId),
    queryFn: () => fetchProjectCustomFields(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    customFields: query.data ?? [],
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

export function useCustomFieldMutations(organizationId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  const customFieldsKey = workspaceKeys.projectCustomFields(projectId);

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function invalidate(): Promise<void> {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: customFieldsKey }),
      queryClient.invalidateQueries({ queryKey: ["workspace", "card"] }),
    ]).then(() => undefined);
  }

  const createCustomField = useMutation({
    mutationFn: (input: CreateCustomFieldInput) =>
      createCustomFieldRequest(requireOrganization(), projectId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customFieldsKey }),
  });

  const updateCustomField = useMutation({
    mutationFn: (input: { fieldId: string; values: UpdateCustomFieldInput }) =>
      updateCustomFieldRequest(requireOrganization(), input.fieldId, input.values),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customFieldsKey }),
  });

  const deleteCustomField = useMutation({
    mutationFn: (field: WorkspaceCustomField) =>
      deleteCustomFieldRequest(requireOrganization(), field.id),
    onSuccess: invalidate,
  });

  return { createCustomField, updateCustomField, deleteCustomField };
}

export type CustomFieldMutations = ReturnType<typeof useCustomFieldMutations>;
