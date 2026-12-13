"use client";

import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";

import type { ViewCalendarPage, ViewFiltersMetadata, ViewListPage } from "@/lib/api/workspace";
import type { ViewFilters, ViewSortState } from "@/lib/views/filters";

import { APP_TIME_ZONE } from "@/i18n/routing";
import {
  fetchCalendarView,
  fetchListView,
  fetchViewFilters,
  workspaceKeys,
} from "@/lib/api/workspace";
import { monthRange } from "@/lib/views/calendar";
import { viewFilterKey, viewSortKey } from "@/lib/views/filters";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useViewFilters(projectId: string) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const query = useQuery({
    queryKey: workspaceKeys.viewFilters(projectId),
    queryFn: () => fetchViewFilters(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    filters: query.data as ViewFiltersMetadata | undefined,
    members: query.data?.members ?? [],
    labels: query.data?.labels ?? [],
    customFields: query.data?.customFields ?? [],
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

export function useListView(
  projectId: string,
  filters: ViewFilters,
  sort: ViewSortState,
  limit = 50,
) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const query = useInfiniteQuery({
    queryKey: workspaceKeys.projectListView(projectId, viewFilterKey(filters), viewSortKey(sort)),
    queryFn: ({ pageParam }) =>
      fetchListView(organizationId ?? "", projectId, {
        filters,
        sort: sort.sort,
        direction: sort.direction,
        limit,
        timezone: APP_TIME_ZONE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage: ViewListPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(organizationId) && projectId.length > 0,
    placeholderData: keepPreviousData,
  });
  const cards = query.data?.pages.flatMap((page) => page.cards) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return {
    cards,
    total,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && query.isLoading),
    isFetching: query.isFetching,
    isError: sessionQuery.isError || query.isError,
    error: sessionQuery.error ?? query.error,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await query.refetch();
      }
    },
  };
}

export function useCalendarView(projectId: string, month: string, filters: ViewFilters) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const range = monthRange(month);
  const query = useQuery({
    queryKey: workspaceKeys.projectCalendarView(projectId, month, viewFilterKey(filters)),
    queryFn: () =>
      fetchCalendarView(organizationId ?? "", projectId, {
        filters,
        from: range.from,
        to: range.to,
        timezone: APP_TIME_ZONE,
      }),
    enabled: Boolean(organizationId) && projectId.length > 0,
    placeholderData: keepPreviousData,
  });

  return {
    calendar: query.data as ViewCalendarPage | undefined,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && query.isLoading),
    isFetching: query.isFetching,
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
