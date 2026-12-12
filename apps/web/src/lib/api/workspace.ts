import { apiRequest, ApiError } from "./client";

import type { ApiRequestOptions } from "./client";

import { getAccessToken } from "@/lib/auth/session";

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type BoardBackgroundPreset = "ocean" | "sunset" | "forest" | "plum" | "slate" | "sand";

export interface WorkspaceProject {
  id: string;
  name: string;
  key: string;
  description: string | null;
  archivedAt: string | null;
  isFavorite: boolean;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceBoard {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  backgroundPreset: BoardBackgroundPreset;
  archivedAt: string | null;
  isFavorite: boolean;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  name: string;
  key: string;
  description?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  key?: string;
  description?: string | null;
}

export interface CreateBoardInput {
  name: string;
  description?: string | null;
  backgroundPreset?: BoardBackgroundPreset;
}

export interface UpdateBoardInput {
  name?: string;
  description?: string | null;
  backgroundPreset?: BoardBackgroundPreset;
}

export interface ProjectAccessMember {
  userId: string;
  email: string;
  name: string | null;
  organizationRole: WorkspaceRole;
  overrideRole: WorkspaceRole | null;
  effectiveRole: WorkspaceRole;
  source: "organization" | "project_override" | "admin_bypass";
}

export type ArchivedFilter = "false" | "true" | "all";

export const workspaceKeys = {
  all: ["workspace"] as const,
  session: ["workspace", "session"] as const,
  projects: (archived: boolean) => ["workspace", "projects", archived] as const,
  project: (projectId: string) => ["workspace", "project", projectId] as const,
  projectAccess: (projectId: string) => ["workspace", "project-access", projectId] as const,
  projectBoards: (projectId: string, archived: boolean) =>
    ["workspace", "project-boards", projectId, archived] as const,
  board: (boardId: string) => ["workspace", "board", boardId] as const,
};

const unauthorizedError = (): ApiError =>
  new ApiError({
    type: "about:blank",
    title: "Unauthorized",
    status: 401,
    detail: "Sign in to open the workspace.",
    instance: "/api/v1/projects",
    requestId: "client",
    code: "UNAUTHENTICATED",
  });

async function authenticatedRequest<T>(
  organizationId: string,
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const accessToken = getAccessToken();

  if (!accessToken) {
    throw unauthorizedError();
  }

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${accessToken}`);
  headers.set("X-Organization-Id", organizationId);

  return apiRequest<T>(path, { ...options, headers });
}

function archivedQuery(archived: boolean): string {
  return archived ? "archived=true" : "archived=false";
}

export function fetchProjects(
  organizationId: string,
  archived: boolean,
): Promise<WorkspaceProject[]> {
  return authenticatedRequest<{ projects: WorkspaceProject[] }>(
    organizationId,
    `/api/v1/projects?${archivedQuery(archived)}`,
  ).then((response) => response.projects);
}

export function fetchProject(organizationId: string, projectId: string): Promise<WorkspaceProject> {
  return authenticatedRequest<{ project: WorkspaceProject }>(
    organizationId,
    `/api/v1/projects/${projectId}`,
  ).then((response) => response.project);
}

export function createProject(
  organizationId: string,
  input: CreateProjectInput,
): Promise<WorkspaceProject> {
  return authenticatedRequest<{ project: WorkspaceProject }>(organizationId, "/api/v1/projects", {
    method: "POST",
    body: input,
  }).then((response) => response.project);
}

export function updateProject(
  organizationId: string,
  projectId: string,
  input: UpdateProjectInput,
): Promise<WorkspaceProject> {
  return authenticatedRequest<{ project: WorkspaceProject }>(
    organizationId,
    `/api/v1/projects/${projectId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.project);
}

export function archiveProject(
  organizationId: string,
  projectId: string,
  archived: boolean,
): Promise<WorkspaceProject> {
  return authenticatedRequest<{ project: WorkspaceProject }>(
    organizationId,
    `/api/v1/projects/${projectId}/archive`,
    {
      method: "POST",
      body: { archived },
    },
  ).then((response) => response.project);
}

export function fetchProjectAccess(
  organizationId: string,
  projectId: string,
): Promise<ProjectAccessMember[]> {
  return authenticatedRequest<{ members: ProjectAccessMember[] }>(
    organizationId,
    `/api/v1/projects/${projectId}/access`,
  ).then((response) => response.members);
}

export function setProjectAccess(
  organizationId: string,
  projectId: string,
  userId: string,
  role: WorkspaceRole,
): Promise<ProjectAccessMember> {
  return authenticatedRequest<{ member: ProjectAccessMember }>(
    organizationId,
    `/api/v1/projects/${projectId}/access/${userId}`,
    {
      method: "PUT",
      body: { role },
    },
  ).then((response) => response.member);
}

export function removeProjectAccess(
  organizationId: string,
  projectId: string,
  userId: string,
): Promise<void> {
  return authenticatedRequest<void>(
    organizationId,
    `/api/v1/projects/${projectId}/access/${userId}`,
    { method: "DELETE" },
  );
}

export function favoriteProject(
  organizationId: string,
  projectId: string,
  favorite: boolean,
): Promise<WorkspaceProject> {
  return authenticatedRequest<{ project: WorkspaceProject }>(
    organizationId,
    `/api/v1/projects/${projectId}/favorite`,
    {
      method: "POST",
      body: { favorite },
    },
  ).then((response) => response.project);
}

export function fetchBoards(
  organizationId: string,
  projectId: string,
  archived: boolean,
): Promise<WorkspaceBoard[]> {
  return authenticatedRequest<{ boards: WorkspaceBoard[] }>(
    organizationId,
    `/api/v1/projects/${projectId}/boards?${archivedQuery(archived)}`,
  ).then((response) => response.boards);
}

export function fetchBoard(organizationId: string, boardId: string): Promise<WorkspaceBoard> {
  return authenticatedRequest<{ board: WorkspaceBoard }>(
    organizationId,
    `/api/v1/boards/${boardId}`,
  ).then((response) => response.board);
}

export function createBoard(
  organizationId: string,
  projectId: string,
  input: CreateBoardInput,
): Promise<WorkspaceBoard> {
  return authenticatedRequest<{ board: WorkspaceBoard }>(
    organizationId,
    `/api/v1/projects/${projectId}/boards`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.board);
}

export function updateBoard(
  organizationId: string,
  boardId: string,
  input: UpdateBoardInput,
): Promise<WorkspaceBoard> {
  return authenticatedRequest<{ board: WorkspaceBoard }>(
    organizationId,
    `/api/v1/boards/${boardId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.board);
}

export function archiveBoard(
  organizationId: string,
  boardId: string,
  archived: boolean,
): Promise<WorkspaceBoard> {
  return authenticatedRequest<{ board: WorkspaceBoard }>(
    organizationId,
    `/api/v1/boards/${boardId}/archive`,
    {
      method: "POST",
      body: { archived },
    },
  ).then((response) => response.board);
}

export function favoriteBoard(
  organizationId: string,
  boardId: string,
  favorite: boolean,
): Promise<WorkspaceBoard> {
  return authenticatedRequest<{ board: WorkspaceBoard }>(
    organizationId,
    `/api/v1/boards/${boardId}/favorite`,
    {
      method: "POST",
      body: { favorite },
    },
  ).then((response) => response.board);
}
