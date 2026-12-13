"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  automationKeys,
  createAutomationRule,
  deleteAutomationRule,
  fetchAutomationRules,
  fetchAutomationRuns,
  updateAutomationRule,
  type AutomationRun,
  type CreateAutomationRuleInput,
} from "@/lib/api/automation";
import { fetchBoardSnapshot, fetchBoardLabels } from "@/lib/api/workspace";
import { useTeamData } from "@/lib/team/use-team";
import { useProjectBoards, useWorkspaceSession } from "@/lib/workspace/use-workspace";

export function useAutomationRules(projectId: string) {
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const query = useQuery({
    queryKey: automationKeys.rules(projectId),
    queryFn: () => fetchAutomationRules(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    rules: query.data ?? [],
    isLoading: session.isLoading || query.isLoading,
    isError: session.isError || query.isError,
    error: session.error ?? query.error,
    refetch: query.refetch,
  };
}

export function useAutomationMutations(projectId: string, organizationId: string | undefined) {
  const queryClient = useQueryClient();

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function invalidate(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: automationKeys.rules(projectId) });
  }

  return {
    create: useMutation({
      mutationFn: (input: CreateAutomationRuleInput) =>
        createAutomationRule(requireOrganization(), projectId, input),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: (input: { ruleId: string; values: Partial<CreateAutomationRuleInput> }) =>
        updateAutomationRule(requireOrganization(), input.ruleId, input.values),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (ruleId: string) => deleteAutomationRule(requireOrganization(), ruleId),
      onSuccess: invalidate,
    }),
  };
}

export function useAutomationRuns(
  ruleId: string | null,
  status: "success" | "failed" | undefined,
  cursor: string | undefined,
) {
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const query = useQuery({
    queryKey: [...automationKeys.runs(ruleId ?? ""), status ?? "all", cursor ?? "first"],
    queryFn: () =>
      fetchAutomationRuns(organizationId ?? "", ruleId ?? "", {
        ...(status ? { status } : {}),
        ...(cursor ? { cursor } : {}),
      }),
    enabled: Boolean(organizationId) && Boolean(ruleId),
  });

  return {
    runs: query.data?.runs ?? [],
    nextCursor: query.data?.nextCursor ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useAutomationOptions(projectId: string) {
  const session = useWorkspaceSession();
  const organizationId = session.data?.membership.organizationId;
  const boards = useProjectBoards(projectId, false);
  const boardIds = boards.boards.map((board) => board.id);
  const snapshots = useQueries({
    queries: boardIds.map((boardId) => ({
      queryKey: ["automation", "board-snapshot", boardId],
      queryFn: () => fetchBoardSnapshot(organizationId ?? "", boardId),
      enabled: Boolean(organizationId),
    })),
  });
  const labels = useQueries({
    queries: boardIds.map((boardId) => ({
      queryKey: ["automation", "board-labels", boardId],
      queryFn: () => fetchBoardLabels(organizationId ?? "", boardId),
      enabled: Boolean(organizationId),
    })),
  });
  const team = useTeamData();
  const lists = snapshots.flatMap((snapshot, index) => {
    const board = boards.boards[index];

    return (snapshot.data?.lists ?? []).map((list) => ({
      id: list.id,
      name: `${board?.name ?? ""} / ${list.name}`,
      boardId: list.boardId,
    }));
  });
  const boardLabels = labels.flatMap((entry, index) =>
    (entry.data ?? []).map((label) => ({
      id: label.id,
      name: `${boards.boards[index]?.name ?? ""} / ${label.name}`,
      color: label.color,
    })),
  );

  return {
    lists,
    labels: boardLabels,
    members: (team.data?.members ?? []).filter((member) => member.status === "active"),
    isLoading: boards.isLoading || team.isLoading || snapshots.some((entry) => entry.isLoading),
    isError: boards.isError || team.isError || snapshots.some((entry) => entry.isError),
  };
}

export type { AutomationRun };
