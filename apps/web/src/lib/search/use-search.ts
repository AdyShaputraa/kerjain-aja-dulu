"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { fetchSearch } from "@/lib/api/search";

export function useGlobalSearch(
  organizationId: string | undefined,
  query: string,
  enabled: boolean,
) {
  const normalized = query.trim();
  const search = useQuery({
    queryKey: ["workspace", "search", normalized],
    queryFn: () => fetchSearch(organizationId ?? "", { q: normalized, limit: 20 }),
    enabled: Boolean(organizationId) && enabled && normalized.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  return {
    results: search.data?.results ?? [],
    isLoading: search.isLoading,
    isFetching: search.isFetching,
    isError: search.isError,
    error: search.error,
    refetch: search.refetch,
  };
}
