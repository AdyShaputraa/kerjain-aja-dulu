"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  CommentAuthor,
  CreateCommentInput,
  UpdateCommentInput,
  WorkspaceComment,
} from "@/lib/api/workspace";

type CreateCommentVariables = {
  input: CreateCommentInput;
  author: CommentAuthor;
};

import {
  createComment as createCommentRequest,
  deleteComment as deleteCommentRequest,
  fetchAttachments,
  fetchCardActivities,
  fetchComments,
  updateComment as updateCommentRequest,
  workspaceKeys,
} from "@/lib/api/workspace";

export function useCardComments(
  organizationId: string | undefined,
  cardId: string,
  enabled: boolean,
) {
  const query = useQuery({
    queryKey: workspaceKeys.cardComments(cardId),
    queryFn: () => fetchComments(organizationId ?? "", cardId),
    enabled: Boolean(organizationId) && cardId.length > 0 && enabled,
  });

  return {
    comments: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useCommentMutations(organizationId: string | undefined, cardId: string) {
  const queryClient = useQueryClient();
  const commentsKey = workspaceKeys.cardComments(cardId);

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  async function invalidate(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: commentsKey });
  }

  const createComment = useMutation({
    mutationFn: (variables: CreateCommentVariables) =>
      createCommentRequest(requireOrganization(), cardId, variables.input),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      const previous = queryClient.getQueryData<WorkspaceComment[]>(commentsKey);
      const optimisticId = `optimistic-${globalThis.crypto.randomUUID()}`;
      const optimistic: WorkspaceComment = {
        id: optimisticId,
        cardId,
        author: variables.author,
        body: variables.input.body,
        mentions: variables.input.mentions,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      queryClient.setQueryData<WorkspaceComment[]>(commentsKey, [...(previous ?? []), optimistic]);

      return { previous, optimisticId };
    },
    onError: (_error, _input, mutationContext) => {
      if (mutationContext?.previous) {
        queryClient.setQueryData(commentsKey, mutationContext.previous);
      }
    },
    onSuccess: (comment, _input, mutationContext) => {
      queryClient.setQueryData<WorkspaceComment[]>(commentsKey, (current) =>
        (current ?? []).map((entry) =>
          entry.id === mutationContext?.optimisticId ? comment : entry,
        ),
      );
    },
    onSettled: invalidate,
  });

  const updateComment = useMutation({
    mutationFn: (input: { commentId: string; values: UpdateCommentInput }) =>
      updateCommentRequest(requireOrganization(), input.commentId, input.values),
    onSuccess: (comment) => {
      queryClient.setQueryData<WorkspaceComment[]>(commentsKey, (current) =>
        (current ?? []).map((entry) => (entry.id === comment.id ? comment : entry)),
      );
    },
    onSettled: invalidate,
  });

  const deleteComment = useMutation({
    mutationFn: (commentId: string) => deleteCommentRequest(requireOrganization(), commentId),
    onMutate: async (commentId) => {
      await queryClient.cancelQueries({ queryKey: commentsKey });
      const previous = queryClient.getQueryData<WorkspaceComment[]>(commentsKey);

      queryClient.setQueryData<WorkspaceComment[]>(commentsKey, (current) =>
        (current ?? []).filter((entry) => entry.id !== commentId),
      );

      return { previous };
    },
    onError: (_error, _commentId, mutationContext) => {
      if (mutationContext?.previous) {
        queryClient.setQueryData(commentsKey, mutationContext.previous);
      }
    },
    onSettled: invalidate,
  });

  return { createComment, updateComment, deleteComment };
}

export function useCardAttachments(
  organizationId: string | undefined,
  cardId: string,
  enabled: boolean,
) {
  const query = useQuery({
    queryKey: workspaceKeys.cardAttachments(cardId),
    queryFn: () => fetchAttachments(organizationId ?? "", cardId),
    enabled: Boolean(organizationId) && cardId.length > 0 && enabled,
  });

  return {
    attachments: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useCardActivities(
  organizationId: string | undefined,
  cardId: string,
  enabled: boolean,
) {
  const query = useInfiniteQuery({
    queryKey: workspaceKeys.cardActivities(cardId),
    queryFn: ({ pageParam }) =>
      fetchCardActivities(organizationId ?? "", cardId, {
        limit: 20,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(organizationId) && cardId.length > 0 && enabled,
  });

  return {
    activities: query.data?.pages.flatMap((page) => page.activities) ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
  };
}
