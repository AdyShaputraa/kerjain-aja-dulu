"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  CreateChecklistItemInput,
  CreateLabelInput,
  CreateSubtaskInput,
  UpdateCardInput,
  UpdateChecklistItemInput,
  UpdateLabelInput,
  UpdateSubtaskInput,
} from "@/lib/api/workspace";

import {
  assignCardLabel,
  clearCardCustomFieldValue as clearCardCustomFieldValueRequest,
  createChecklistItem as createChecklistItemRequest,
  createLabel as createLabelRequest,
  createSubtask as createSubtaskRequest,
  deleteChecklistItem as deleteChecklistItemRequest,
  deleteLabel as deleteLabelRequest,
  deleteSubtask as deleteSubtaskRequest,
  fetchBoardLabels,
  fetchCardDetail,
  moveChecklistItem as moveChecklistItemRequest,
  setCardAssignees as setCardAssigneesRequest,
  setCardCustomFieldValue as setCardCustomFieldValueRequest,
  unassignCardLabel,
  updateCard as updateCardRequest,
  updateChecklistItem as updateChecklistItemRequest,
  updateLabel as updateLabelRequest,
  updateSubtask as updateSubtaskRequest,
  workspaceKeys,
} from "@/lib/api/workspace";

export function useCardDetail(
  organizationId: string | undefined,
  cardId: string,
  enabled: boolean,
) {
  const query = useQuery({
    queryKey: workspaceKeys.cardDetail(cardId),
    queryFn: () => fetchCardDetail(organizationId ?? "", cardId),
    enabled: Boolean(organizationId) && cardId.length > 0 && enabled,
  });

  return {
    card: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useBoardLabels(organizationId: string | undefined, boardId: string) {
  const query = useQuery({
    queryKey: workspaceKeys.boardLabels(boardId),
    queryFn: () => fetchBoardLabels(organizationId ?? "", boardId),
    enabled: Boolean(organizationId) && boardId.length > 0,
  });

  return {
    labels: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useCardDetailMutations(
  organizationId: string | undefined,
  boardId: string,
  cardId: string,
) {
  const queryClient = useQueryClient();
  const detailKey = workspaceKeys.cardDetail(cardId);
  const labelsKey = workspaceKeys.boardLabels(boardId);
  const snapshotKey = workspaceKeys.boardSnapshot(boardId);

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function invalidateDetail(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: detailKey });
  }

  function invalidateCard(): Promise<void> {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: detailKey }),
      queryClient.invalidateQueries({ queryKey: snapshotKey }),
    ]).then(() => undefined);
  }

  function invalidateLabels(): Promise<void> {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: labelsKey }),
      queryClient.invalidateQueries({ queryKey: detailKey }),
    ]).then(() => undefined);
  }

  const updateCard = useMutation({
    mutationFn: (input: UpdateCardInput) => updateCardRequest(requireOrganization(), cardId, input),
    onSuccess: invalidateCard,
  });

  const setAssignees = useMutation({
    mutationFn: (userIds: string[]) =>
      setCardAssigneesRequest(requireOrganization(), cardId, userIds),
    onSuccess: invalidateDetail,
  });

  const setCustomFieldValue = useMutation({
    mutationFn: (input: { fieldId: string; value: string | number }) =>
      setCardCustomFieldValueRequest(requireOrganization(), cardId, input.fieldId, input.value),
    onSuccess: invalidateCard,
  });

  const clearCustomFieldValue = useMutation({
    mutationFn: (fieldId: string) =>
      clearCardCustomFieldValueRequest(requireOrganization(), cardId, fieldId),
    onSuccess: invalidateCard,
  });

  const createLabel = useMutation({
    mutationFn: (input: CreateLabelInput) =>
      createLabelRequest(requireOrganization(), boardId, input),
    onSuccess: invalidateLabels,
  });

  const updateLabel = useMutation({
    mutationFn: (input: { labelId: string; values: UpdateLabelInput }) =>
      updateLabelRequest(requireOrganization(), input.labelId, input.values),
    onSuccess: invalidateLabels,
  });

  const deleteLabel = useMutation({
    mutationFn: (labelId: string) => deleteLabelRequest(requireOrganization(), labelId),
    onSuccess: invalidateLabels,
  });

  const assignLabel = useMutation({
    mutationFn: (labelId: string) => assignCardLabel(requireOrganization(), cardId, labelId),
    onSuccess: invalidateDetail,
  });

  const unassignLabel = useMutation({
    mutationFn: (labelId: string) => unassignCardLabel(requireOrganization(), cardId, labelId),
    onSuccess: invalidateDetail,
  });

  const createChecklistItem = useMutation({
    mutationFn: (input: CreateChecklistItemInput) =>
      createChecklistItemRequest(requireOrganization(), cardId, input),
    onSuccess: invalidateDetail,
  });

  const updateChecklistItem = useMutation({
    mutationFn: (input: { itemId: string; values: UpdateChecklistItemInput }) =>
      updateChecklistItemRequest(requireOrganization(), input.itemId, input.values),
    onSuccess: invalidateDetail,
  });

  const deleteChecklistItem = useMutation({
    mutationFn: (itemId: string) => deleteChecklistItemRequest(requireOrganization(), itemId),
    onSuccess: invalidateDetail,
  });

  const moveChecklistItem = useMutation({
    mutationFn: (input: { itemId: string; beforeId: string | null; afterId: string | null }) =>
      moveChecklistItemRequest(requireOrganization(), input.itemId, {
        beforeId: input.beforeId,
        afterId: input.afterId,
      }),
    onSuccess: invalidateDetail,
  });

  const createSubtask = useMutation({
    mutationFn: (input: CreateSubtaskInput) =>
      createSubtaskRequest(requireOrganization(), cardId, input),
    onSuccess: invalidateDetail,
  });

  const updateSubtask = useMutation({
    mutationFn: (input: { subtaskId: string; values: UpdateSubtaskInput }) =>
      updateSubtaskRequest(requireOrganization(), input.subtaskId, input.values),
    onSuccess: invalidateDetail,
  });

  const deleteSubtask = useMutation({
    mutationFn: (subtaskId: string) => deleteSubtaskRequest(requireOrganization(), subtaskId),
    onSuccess: invalidateDetail,
  });

  return {
    updateCard,
    setAssignees,
    setCustomFieldValue,
    clearCustomFieldValue,
    createLabel,
    updateLabel,
    deleteLabel,
    assignLabel,
    unassignLabel,
    createChecklistItem,
    updateChecklistItem,
    deleteChecklistItem,
    moveChecklistItem,
    createSubtask,
    updateSubtask,
    deleteSubtask,
  };
}

export type CardDetailMutations = ReturnType<typeof useCardDetailMutations>;
