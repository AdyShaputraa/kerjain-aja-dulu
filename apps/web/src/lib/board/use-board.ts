"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  BoardSnapshot,
  CreateCardInput,
  MoveCardInput,
  MoveListInput,
  UpdateCardInput,
} from "@/lib/api/workspace";

import {
  archiveList as archiveListRequest,
  createCard as createCardRequest,
  createList as createListRequest,
  deleteCard as deleteCardRequest,
  fetchBoardSnapshot,
  moveCard as moveCardRequest,
  moveList as moveListRequest,
  updateCard as updateCardRequest,
  updateList as updateListRequest,
  workspaceKeys,
} from "@/lib/api/workspace";
import { applyCardMove, applyListMove } from "@/lib/board/board-state";
import {
  boardFilterKey,
  EMPTY_BOARD_FILTERS,
  type BoardSnapshotFilters,
} from "@/lib/board/filters";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useBoardSnapshot(
  boardId: string,
  filters: BoardSnapshotFilters = EMPTY_BOARD_FILTERS,
) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const snapshotQuery = useQuery({
    queryKey: workspaceKeys.boardSnapshot(boardId, boardFilterKey(filters)),
    queryFn: () => fetchBoardSnapshot(organizationId ?? "", boardId, filters),
    enabled: Boolean(organizationId) && boardId.length > 0,
    placeholderData: keepPreviousData,
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    snapshot: snapshotQuery.data,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && snapshotQuery.isLoading),
    isFetching: snapshotQuery.isFetching,
    isError: sessionQuery.isError || snapshotQuery.isError,
    error: sessionQuery.error ?? snapshotQuery.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await snapshotQuery.refetch();
      }
    },
  };
}

export function useBoardMutations(
  organizationId: string | undefined,
  boardId: string,
  filters: BoardSnapshotFilters = EMPTY_BOARD_FILTERS,
) {
  const queryClient = useQueryClient();
  const snapshotKey = workspaceKeys.boardSnapshot(boardId, boardFilterKey(filters));

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function invalidateSnapshot(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: snapshotKey });
  }

  const moveCard = useMutation({
    mutationFn: (input: MoveCardInput & { cardId: string }) =>
      moveCardRequest(requireOrganization(), input.cardId, {
        listId: input.listId,
        beforeId: input.beforeId,
        afterId: input.afterId,
      }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: snapshotKey });
      const previous = queryClient.getQueryData<BoardSnapshot>(snapshotKey);

      if (previous) {
        queryClient.setQueryData(snapshotKey, applyCardMove(previous, input));
      }

      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(snapshotKey, context.previous);
      }
    },
    onSettled: invalidateSnapshot,
  });

  const moveList = useMutation({
    mutationFn: (input: MoveListInput & { listId: string }) =>
      moveListRequest(requireOrganization(), input.listId, {
        beforeId: input.beforeId,
        afterId: input.afterId,
      }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: snapshotKey });
      const previous = queryClient.getQueryData<BoardSnapshot>(snapshotKey);

      if (previous) {
        queryClient.setQueryData(snapshotKey, applyListMove(previous, input));
      }

      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(snapshotKey, context.previous);
      }
    },
    onSettled: invalidateSnapshot,
  });

  const createList = useMutation({
    mutationFn: (input: { name: string }) =>
      createListRequest(requireOrganization(), boardId, input),
    onSuccess: invalidateSnapshot,
  });

  const updateList = useMutation({
    mutationFn: (input: { listId: string; name: string }) =>
      updateListRequest(requireOrganization(), input.listId, { name: input.name }),
    onSuccess: invalidateSnapshot,
  });

  const archiveList = useMutation({
    mutationFn: (input: { listId: string }) =>
      archiveListRequest(requireOrganization(), input.listId),
    onSuccess: invalidateSnapshot,
  });

  const createCard = useMutation({
    mutationFn: (input: CreateCardInput & { listId: string }) =>
      createCardRequest(requireOrganization(), input.listId, {
        title: input.title,
        description: input.description,
        dueDate: input.dueDate,
      }),
    onSuccess: invalidateSnapshot,
  });

  const updateCard = useMutation({
    mutationFn: (input: { cardId: string; values: UpdateCardInput }) =>
      updateCardRequest(requireOrganization(), input.cardId, input.values),
    onSuccess: invalidateSnapshot,
  });

  const deleteCard = useMutation({
    mutationFn: (input: { cardId: string }) =>
      deleteCardRequest(requireOrganization(), input.cardId),
    onSuccess: invalidateSnapshot,
  });

  return {
    moveCard,
    moveList,
    createList,
    updateList,
    archiveList,
    createCard,
    updateCard,
    deleteCard,
  };
}

export type BoardMutations = ReturnType<typeof useBoardMutations>;
