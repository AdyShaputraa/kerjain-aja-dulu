"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  ArchivedFilter,
  BoardBackgroundPreset,
  CreateBoardInput,
  CreateProjectInput,
  UpdateBoardInput,
  UpdateProjectInput,
  WorkspaceBoard,
  WorkspaceProject,
  WorkspaceRole,
  ProjectAccessMember,
} from "@/lib/api/workspace";
import type { AuthMembership, Session } from "@/lib/auth/session";

import { ApiError } from "@/lib/api/client";
import {
  archiveBoard as archiveBoardRequest,
  archiveProject as archiveProjectRequest,
  createBoard as createBoardRequest,
  createProject as createProjectRequest,
  favoriteBoard as favoriteBoardRequest,
  favoriteProject as favoriteProjectRequest,
  fetchBoard,
  fetchBoards,
  fetchProject,
  fetchProjectAccess,
  fetchProjects,
  removeProjectAccess as removeProjectAccessRequest,
  setProjectAccess as setProjectAccessRequest,
  updateBoard as updateBoardRequest,
  updateProject as updateProjectRequest,
  workspaceKeys,
} from "@/lib/api/workspace";
import { getSession } from "@/lib/auth/session";

export interface WorkspaceSession {
  session: Session;
  membership: AuthMembership;
}

async function loadWorkspaceSession(): Promise<WorkspaceSession> {
  const session = await getSession();

  if (!session) {
    throw new ApiError({
      type: "about:blank",
      title: "Unauthorized",
      status: 401,
      detail: "Sign in to open the workspace.",
      instance: "/api/v1/auth/me",
      requestId: "client",
      code: "UNAUTHENTICATED",
    });
  }

  const membership = session.memberships[0];

  if (!membership) {
    throw new ApiError({
      type: "about:blank",
      title: "Forbidden",
      status: 403,
      detail: "You do not have an active organization membership.",
      instance: "/api/v1/auth/me",
      requestId: "client",
      code: "NO_ACTIVE_MEMBERSHIP",
    });
  }

  return { session, membership };
}

export function useWorkspaceSession() {
  return useQuery<WorkspaceSession>({
    queryKey: workspaceKeys.session,
    queryFn: loadWorkspaceSession,
    staleTime: 60_000,
  });
}

export function useProjects(archived: boolean) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const projectsQuery = useQuery({
    queryKey: workspaceKeys.projects(archived),
    queryFn: () => fetchProjects(organizationId ?? "", archived),
    enabled: Boolean(organizationId),
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    projects: projectsQuery.data ?? [],
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && projectsQuery.isLoading),
    isError: sessionQuery.isError || projectsQuery.isError,
    error: sessionQuery.error ?? projectsQuery.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await projectsQuery.refetch();
      }
    },
  };
}

export function useProject(projectId: string) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const projectQuery = useQuery({
    queryKey: workspaceKeys.project(projectId),
    queryFn: () => fetchProject(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    project: projectQuery.data,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && projectQuery.isLoading),
    isError: sessionQuery.isError || projectQuery.isError,
    error: sessionQuery.error ?? projectQuery.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await projectQuery.refetch();
      }
    },
  };
}

export function useProjectAccess(projectId: string) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const accessQuery = useQuery({
    queryKey: workspaceKeys.projectAccess(projectId),
    queryFn: () => fetchProjectAccess(organizationId ?? "", projectId),
    enabled: Boolean(organizationId) && projectId.length > 0,
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    members: accessQuery.data ?? [],
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && accessQuery.isLoading),
    isError: sessionQuery.isError || accessQuery.isError,
    error: sessionQuery.error ?? accessQuery.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await accessQuery.refetch();
      }
    },
  };
}

export function useProjectBoards(projectId: string, archived: boolean) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const projectQuery = useQuery({
    queryKey: workspaceKeys.project(projectId),
    queryFn: () => fetchProject(organizationId ?? "", projectId),
    enabled: Boolean(organizationId),
  });
  const boardsQuery = useQuery({
    queryKey: workspaceKeys.projectBoards(projectId, archived),
    queryFn: () => fetchBoards(organizationId ?? "", projectId, archived),
    enabled: Boolean(organizationId) && projectQuery.isSuccess,
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    project: projectQuery.data,
    boards: boardsQuery.data ?? [],
    isLoading:
      sessionQuery.isLoading ||
      (Boolean(organizationId) && projectQuery.isLoading) ||
      (projectQuery.isSuccess && boardsQuery.isLoading),
    isError: sessionQuery.isError || projectQuery.isError || boardsQuery.isError,
    error: sessionQuery.error ?? projectQuery.error ?? boardsQuery.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await Promise.all([projectQuery.refetch(), boardsQuery.refetch()]);
      }
    },
  };
}

export function useBoard(boardId: string) {
  const sessionQuery = useWorkspaceSession();
  const organizationId = sessionQuery.data?.membership.organizationId;
  const boardQuery = useQuery({
    queryKey: workspaceKeys.board(boardId),
    queryFn: () => fetchBoard(organizationId ?? "", boardId),
    enabled: Boolean(organizationId),
  });

  return {
    session: sessionQuery.data?.session,
    membership: sessionQuery.data?.membership,
    board: boardQuery.data,
    isLoading: sessionQuery.isLoading || (Boolean(organizationId) && boardQuery.isLoading),
    isError: sessionQuery.isError || boardQuery.isError,
    error: sessionQuery.error ?? boardQuery.error,
    refetch: async () => {
      const session = await sessionQuery.refetch();

      if (!session.isError) {
        await boardQuery.refetch();
      }
    },
  };
}

export function useWorkspaceMutations(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  function requireOrganization(): string {
    if (!organizationId) {
      throw new Error("Organization is not ready.");
    }

    return organizationId;
  }

  function invalidate(): Promise<void> {
    return queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
  }

  const createProject = useMutation({
    mutationFn: (input: CreateProjectInput) => createProjectRequest(requireOrganization(), input),
    onSuccess: invalidate,
  });
  const updateProject = useMutation({
    mutationFn: (input: { projectId: string; values: UpdateProjectInput }) =>
      updateProjectRequest(requireOrganization(), input.projectId, input.values),
    onSuccess: invalidate,
  });
  const archiveProject = useMutation({
    mutationFn: (input: { projectId: string; archived: boolean }) =>
      archiveProjectRequest(requireOrganization(), input.projectId, input.archived),
    onSuccess: invalidate,
  });
  const favoriteProject = useMutation({
    mutationFn: (input: { projectId: string; favorite: boolean }) =>
      favoriteProjectRequest(requireOrganization(), input.projectId, input.favorite),
    onSuccess: invalidate,
  });
  const createBoard = useMutation({
    mutationFn: (input: { projectId: string; values: CreateBoardInput }) =>
      createBoardRequest(requireOrganization(), input.projectId, input.values),
    onSuccess: invalidate,
  });
  const updateBoard = useMutation({
    mutationFn: (input: { boardId: string; values: UpdateBoardInput }) =>
      updateBoardRequest(requireOrganization(), input.boardId, input.values),
    onSuccess: invalidate,
  });
  const archiveBoard = useMutation({
    mutationFn: (input: { boardId: string; archived: boolean }) =>
      archiveBoardRequest(requireOrganization(), input.boardId, input.archived),
    onSuccess: invalidate,
  });
  const favoriteBoard = useMutation({
    mutationFn: (input: { boardId: string; favorite: boolean }) =>
      favoriteBoardRequest(requireOrganization(), input.boardId, input.favorite),
    onSuccess: invalidate,
  });
  const setProjectAccess = useMutation({
    mutationFn: (input: { projectId: string; userId: string; role: WorkspaceRole }) =>
      setProjectAccessRequest(requireOrganization(), input.projectId, input.userId, input.role),
    onSuccess: invalidate,
  });
  const removeProjectAccess = useMutation({
    mutationFn: (input: { projectId: string; userId: string }) =>
      removeProjectAccessRequest(requireOrganization(), input.projectId, input.userId),
    onSuccess: invalidate,
  });

  return {
    createProject,
    updateProject,
    archiveProject,
    favoriteProject,
    createBoard,
    updateBoard,
    archiveBoard,
    favoriteBoard,
    setProjectAccess,
    removeProjectAccess,
  };
}

export const BOARD_BACKGROUND_CLASSES: Record<BoardBackgroundPreset, string> = {
  ocean: "bg-gradient-to-br from-blue-800 to-sky-700",
  sunset: "bg-gradient-to-br from-orange-800 to-rose-800",
  forest: "bg-gradient-to-br from-emerald-900 to-green-800",
  plum: "bg-gradient-to-br from-purple-900 to-fuchsia-900",
  slate: "bg-gradient-to-br from-slate-800 to-slate-700",
  sand: "bg-gradient-to-br from-amber-900 to-orange-800",
};

export type {
  ArchivedFilter,
  WorkspaceBoard,
  WorkspaceProject,
  WorkspaceRole,
  ProjectAccessMember,
};
