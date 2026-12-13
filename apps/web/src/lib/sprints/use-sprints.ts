"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  CompleteSprintInput,
  CreateSprintInput,
  StartSprintInput,
  UpdateSprintInput,
} from "@/lib/api/workspace";

import {
  assignCardToSprint as assignCardToSprintRequest,
  completeSprint as completeSprintRequest,
  createSprint as createSprintRequest,
  deleteSprint as deleteSprintRequest,
  fetchBacklog,
  fetchSprintBoard,
  fetchSprints,
  moveCardToBacklog as moveCardToBacklogRequest,
  reorderBacklogCard as reorderBacklogCardRequest,
  startSprint as startSprintRequest,
  updateSprint as updateSprintRequest,
  workspaceKeys,
} from "@/lib/api/workspace";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useSprints(projectId: string) {
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.projectSprints(projectId),
    queryFn: () => fetchSprints(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    sprints: query.data ?? [],
    isLoading: session.isLoading || (Boolean(organizationId) && query.isLoading),
    isError: session.isError || query.isError,
    error: session.error ?? query.error,
    refetch: query.refetch,
  };
}

export function useBacklog(projectId: string) {
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.projectBacklog(projectId),
    queryFn: () => fetchBacklog(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    cards: query.data ?? [],
    isLoading: session.isLoading || (Boolean(organizationId) && query.isLoading),
    isError: session.isError || query.isError,
    error: session.error ?? query.error,
    refetch: query.refetch,
  };
}

export function useSprintBoard(sprintId: string | null) {
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.sprintBoard(sprintId ?? ""),
    queryFn: () => fetchSprintBoard(organizationId ?? "", sprintId ?? ""),
    enabled: Boolean(organizationId) && Boolean(sprintId),
  });

  return {
    board: query.data,
    isLoading: session.isLoading || (Boolean(sprintId) && query.isLoading),
    isError: session.isError || query.isError,
    error: session.error ?? query.error,
    refetch: query.refetch,
  };
}

export function useSprintMutations(organizationId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  async function invalidateSprintData(): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: workspaceKeys.projectSprints(projectId) }),
      queryClient.invalidateQueries({ queryKey: workspaceKeys.projectBacklog(projectId) }),
      queryClient.invalidateQueries({ queryKey: ["workspace", "sprint-board"] }),
      queryClient.invalidateQueries({ queryKey: ["workspace", "board"] }),
    ]);
  }

  const createSprint = useMutation({
    mutationFn: (input: CreateSprintInput) =>
      createSprintRequest(requireOrganization(), projectId, input),
    onSuccess: invalidateSprintData,
  });

  const updateSprint = useMutation({
    mutationFn: (input: { sprintId: string; values: UpdateSprintInput }) =>
      updateSprintRequest(requireOrganization(), input.sprintId, input.values),
    onSuccess: invalidateSprintData,
  });

  const deleteSprint = useMutation({
    mutationFn: (sprintId: string) => deleteSprintRequest(requireOrganization(), sprintId),
    onSuccess: invalidateSprintData,
  });

  const startSprint = useMutation({
    mutationFn: (input: { sprintId: string; values: StartSprintInput }) =>
      startSprintRequest(requireOrganization(), input.sprintId, input.values),
    onSuccess: invalidateSprintData,
  });

  const completeSprint = useMutation({
    mutationFn: (input: { sprintId: string; values: CompleteSprintInput }) =>
      completeSprintRequest(requireOrganization(), input.sprintId, input.values),
    onSuccess: invalidateSprintData,
  });

  const assignCard = useMutation({
    mutationFn: (input: { cardId: string; sprintId: string }) =>
      assignCardToSprintRequest(requireOrganization(), input.cardId, input.sprintId),
    onSuccess: invalidateSprintData,
  });

  const moveToBacklog = useMutation({
    mutationFn: (cardId: string) => moveCardToBacklogRequest(requireOrganization(), cardId),
    onSuccess: invalidateSprintData,
  });

  const reorder = useMutation({
    mutationFn: (input: { cardId: string; beforeId: string | null; afterId: string | null }) =>
      reorderBacklogCardRequest(requireOrganization(), input.cardId, {
        beforeId: input.beforeId,
        afterId: input.afterId,
      }),
    onSuccess: invalidateSprintData,
  });

  return {
    createSprint,
    updateSprint,
    deleteSprint,
    startSprint,
    completeSprint,
    assignCard,
    moveToBacklog,
    reorder,
  };
}

export type SprintMutations = ReturnType<typeof useSprintMutations>;
