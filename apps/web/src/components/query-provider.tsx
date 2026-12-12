"use client";

import * as Sentry from "@sentry/nextjs";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";

import { ApiError } from "@/lib/api/client";

import type { ReactNode } from "react";

const QueryDevtools =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("./dev/query-devtools"), { ssr: false })
    : null;

export function isReportableError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return !error.isClientError;
  }

  return true;
}

function reportError(error: unknown): void {
  if (isReportableError(error)) {
    Sentry.captureException(error);
  }
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => reportError(error),
    }),
    mutationCache: new MutationCache({
      onError: (error) => reportError(error),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && error.isClientError) {
            return false;
          }

          return failureCount < 2;
        },
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10_000),
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {QueryDevtools ? <QueryDevtools /> : null}
    </QueryClientProvider>
  );
}

export { QueryProvider };
