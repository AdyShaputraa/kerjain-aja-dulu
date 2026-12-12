"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api/notifications";
import { workspaceKeys, type NotificationFilter } from "@/lib/api/workspace";

export function useNotifications(
  organizationId: string | undefined,
  filter: NotificationFilter,
  enabled: boolean,
) {
  const query = useInfiniteQuery({
    queryKey: workspaceKeys.notifications(filter),
    queryFn: ({ pageParam }) =>
      fetchNotifications(organizationId ?? "", {
        filter,
        limit: 20,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(organizationId) && enabled,
    staleTime: 15_000,
  });
  const pages = query.data?.pages ?? [];

  return {
    notifications: pages.flatMap((page) => page.notifications),
    unreadCount: pages[0]?.unreadCount ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
  };
}

export function useUnreadNotificationCount(organizationId: string | undefined, enabled: boolean) {
  const query = useQuery({
    queryKey: workspaceKeys.notificationUnreadCount(),
    queryFn: () => fetchUnreadCount(organizationId ?? ""),
    enabled: Boolean(organizationId) && enabled,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  return {
    unreadCount: query.data ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useNotificationMutations(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function invalidate(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: ["workspace", "notifications"] });
  }

  const markRead = useMutation({
    mutationFn: (notificationId: string) =>
      markNotificationRead(requireOrganization(), notificationId),
    onSuccess: invalidate,
  });

  const markAllRead = useMutation({
    mutationFn: () => markAllNotificationsRead(requireOrganization()),
    onSuccess: invalidate,
  });

  return { markRead, markAllRead };
}
