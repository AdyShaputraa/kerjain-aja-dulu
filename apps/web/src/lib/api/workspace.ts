import { apiRequest, ApiError } from "./client";

import type { ApiRequestOptions } from "./client";

import { getAccessToken } from "@/lib/auth/session";
import {
  boardFilterKey,
  EMPTY_BOARD_FILTERS,
  filtersToSearchParams,
  type BoardSnapshotFilters,
} from "@/lib/board/filters";

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type BoardBackgroundPreset = "ocean" | "sunset" | "forest" | "plum" | "slate" | "sand";
export type NotificationFilter = "all" | "unread";
export type CardType = "task" | "bug" | "story";
export type SprintStatus = "planned" | "active" | "completed";
export type SprintCarryOverTarget = "backlog" | "sprint";
export type CustomFieldType = "text" | "number" | "date" | "select";

export interface WorkspaceCustomField {
  id: string;
  projectId: string;
  name: string;
  key: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  position: string;
  createdAt: string;
  updatedAt: string;
}

export interface CardCustomField {
  id: string;
  key: string;
  name: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  value: string | number | null;
}

export interface CreateCustomFieldInput {
  name: string;
  key: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
}

export interface UpdateCustomFieldInput {
  name?: string;
  key?: string;
  type?: CustomFieldType;
  options?: string[];
  required?: boolean;
}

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

export interface WorkspaceList {
  id: string;
  boardId: string;
  name: string;
  position: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceCard {
  id: string;
  boardId: string;
  listId: string;
  title: string;
  description: string | null;
  type?: CardType;
  position: string;
  sprintId?: string | null;
  backlogRank?: string | null;
  parentCardId?: string | null;
  isSubtask?: boolean;
  completedAt?: string | null;
  dueDate: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSprint {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  startDate: string | null;
  endDate: string | null;
  status: SprintStatus;
  cardCount: number;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SprintBoardList {
  id: string;
  boardId: string;
  name: string;
  position: string;
  createdAt: string;
  updatedAt: string;
}

export interface SprintBoardData {
  sprint: WorkspaceSprint;
  boards: { id: string; name: string }[];
  lists: SprintBoardList[];
  cards: WorkspaceCard[];
}

export interface BacklogCard extends WorkspaceCard {
  boardName: string;
  listName: string;
}

export interface WorkspaceLabel {
  id: string;
  boardId: string;
  name: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface CardAssignee {
  userId: string;
  name: string | null;
  email: string;
}

export interface ChecklistItem {
  id: string;
  cardId: string;
  content: string;
  position: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CardSubtask {
  id: string;
  title: string;
  completedAt: string | null;
  assignees: CardAssignee[];
  createdAt: string;
  updatedAt: string;
}

export interface CardDetail extends WorkspaceCard {
  parentCardId: string | null;
  isSubtask: boolean;
  completedAt: string | null;
  labels: WorkspaceLabel[];
  assignees: CardAssignee[];
  checklistItems: ChecklistItem[];
  subtasks: CardSubtask[];
  customFields: CardCustomField[];
}

export interface CommentAuthor {
  id: string;
  name: string | null;
  email: string;
}

export interface WorkspaceComment {
  id: string;
  cardId: string;
  author: CommentAuthor;
  body: string;
  mentions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceAttachment {
  id: string;
  cardId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: "pending" | "ready";
  uploader: CommentAuthor;
  createdAt: string;
}

export interface PresignedAttachment {
  attachment: WorkspaceAttachment;
  uploadUrl: string;
  method: "PUT";
  expiresAt: string;
}

export interface AttachmentDownload {
  url: string;
  fileName: string;
  expiresAt: string;
}

export interface WorkspaceActivity {
  id: string;
  verb: string;
  entityType: string;
  entityId: string;
  boardId: string | null;
  sprintId: string | null;
  cardId: string | null;
  actor: CommentAuthor;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ActivityPage {
  activities: WorkspaceActivity[];
  nextCursor: string | null;
}

export interface BoardSnapshot {
  board: WorkspaceBoard;
  lists: WorkspaceList[];
  cards: WorkspaceCard[];
  version: string;
}

export type ViewSortField = "title" | "due_date" | "assignee" | "status" | "updated_at";
export type ViewSortDirection = "asc" | "desc";
export type ViewDue = "overdue" | "today" | "week" | "none";

export interface ViewFiltersMetadata {
  members: ProjectAccessMember[];
  labels: WorkspaceLabel[];
  customFields: WorkspaceCustomField[];
}

export interface ViewListCard {
  id: string;
  title: string;
  boardId: string;
  boardName: string;
  listId: string;
  listName: string;
  type: CardType;
  dueDate: string | null;
  completedAt: string | null;
  updatedAt: string;
  assignees: Array<{ userId: string; name: string | null; email: string }>;
  labels: WorkspaceLabel[];
  customFields: CardCustomField[];
}

export interface ViewListPage {
  cards: ViewListCard[];
  nextCursor: string | null;
  total: number;
  sort: ViewSortField;
  direction: ViewSortDirection;
}

export interface ViewCalendarDay {
  date: string;
  cards: ViewListCard[];
}

export interface ViewCalendarPage {
  timezone: string;
  from: string;
  to: string;
  days: ViewCalendarDay[];
}

export interface ViewQueryFilters {
  assignee: string[];
  label: string[];
  due?: ViewDue;
  custom: Record<string, string>;
}

export interface ListViewInput {
  filters: ViewQueryFilters;
  sort: ViewSortField;
  direction: ViewSortDirection;
  limit?: number;
  cursor?: string;
  timezone: string;
}

export interface CalendarViewInput {
  filters: ViewQueryFilters;
  from: string;
  to: string;
  timezone: string;
}

export interface PresenceUser {
  userId: string;
  name: string | null;
  email: string;
  joinedAt: string;
  lastSeenAt: string;
}

export interface CreateListInput {
  name: string;
}

export interface MoveListInput {
  beforeId: string | null;
  afterId: string | null;
}

export interface CreateCardInput {
  title: string;
  description?: string | null;
  type?: CardType;
  dueDate?: string | null;
}

export interface UpdateCardInput {
  title?: string;
  description?: string | null;
  type?: CardType;
  dueDate?: string | null;
}

export interface CreateSprintInput {
  name: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface UpdateSprintInput {
  name?: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface StartSprintInput {
  startDate?: string | null;
  endDate?: string | null;
}

export interface CompleteSprintInput {
  carryOver: SprintCarryOverTarget;
  carryOverSprintId?: string;
}

export interface BacklogMoveInput {
  beforeId: string | null;
  afterId: string | null;
}

export interface CreateLabelInput {
  name: string;
  color?: string;
}

export interface UpdateLabelInput {
  name?: string;
  color?: string;
}

export interface CreateChecklistItemInput {
  content: string;
}

export interface UpdateChecklistItemInput {
  content?: string;
  completed?: boolean;
}

export interface CreateSubtaskInput {
  title: string;
  assigneeId?: string | null;
}

export interface UpdateSubtaskInput {
  title?: string;
  completed?: boolean;
  assigneeId?: string | null;
}

export interface CreateCommentInput {
  body: string;
  mentions: string[];
}

export interface UpdateCommentInput {
  body?: string;
  mentions?: string[];
}

export interface PresignAttachmentInput {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  attachmentId?: string;
}

export interface MoveCardInput {
  listId: string;
  beforeId: string | null;
  afterId: string | null;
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
  sso: ["workspace", "sso"] as const,
  projects: (archived: boolean) => ["workspace", "projects", archived] as const,
  project: (projectId: string) => ["workspace", "project", projectId] as const,
  projectAccess: (projectId: string) => ["workspace", "project-access", projectId] as const,
  projectBoards: (projectId: string, archived: boolean) =>
    ["workspace", "project-boards", projectId, archived] as const,
  board: (boardId: string) => ["workspace", "board", boardId] as const,
  boardSnapshotPrefix: (boardId: string) => ["workspace", "board", boardId, "snapshot"] as const,
  boardSnapshot: (boardId: string, filterKey = boardFilterKey(EMPTY_BOARD_FILTERS)) =>
    ["workspace", "board", boardId, "snapshot", filterKey] as const,
  boardLabels: (boardId: string) => ["workspace", "board", boardId, "labels"] as const,
  projectSprints: (projectId: string) => ["workspace", "project-sprints", projectId] as const,
  projectCustomFields: (projectId: string) =>
    ["workspace", "project-custom-fields", projectId] as const,
  viewFilters: (projectId: string) => ["workspace", "view-filters", projectId] as const,
  projectListView: (projectId: string, filterKey: string, sortKey: string) =>
    ["workspace", "project-list-view", projectId, filterKey, sortKey] as const,
  projectCalendarView: (projectId: string, month: string, filterKey: string) =>
    ["workspace", "project-calendar-view", projectId, month, filterKey] as const,
  projectBacklog: (projectId: string) => ["workspace", "project-backlog", projectId] as const,
  sprintBoard: (sprintId: string) => ["workspace", "sprint-board", sprintId] as const,
  sprintActivities: (sprintId: string) => ["workspace", "sprint-activities", sprintId] as const,
  cardDetail: (cardId: string) => ["workspace", "card", cardId, "detail"] as const,
  cardComments: (cardId: string) => ["workspace", "card", cardId, "comments"] as const,
  cardAttachments: (cardId: string) => ["workspace", "card", cardId, "attachments"] as const,
  cardActivities: (cardId: string) => ["workspace", "card", cardId, "activities"] as const,
  notifications: (filter: NotificationFilter) =>
    ["workspace", "notifications", "list", filter] as const,
  notificationUnreadCount: () => ["workspace", "notifications", "unread-count"] as const,
  notificationPreferences: () => ["workspace", "notifications", "preferences"] as const,
  userProfile: () => ["workspace", "user-profile"] as const,
  organization: () => ["workspace", "organization"] as const,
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

export async function authenticatedRequest<T>(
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

export function fetchBoardSnapshot(
  organizationId: string,
  boardId: string,
  filters: BoardSnapshotFilters = EMPTY_BOARD_FILTERS,
): Promise<BoardSnapshot> {
  const query = filtersToSearchParams(filters).toString();

  return authenticatedRequest<{ snapshot: BoardSnapshot }>(
    organizationId,
    `/api/v1/boards/${boardId}/snapshot${query ? `?${query}` : ""}`,
  ).then((response) => response.snapshot);
}

export function boardSnapshotQueryKey(boardId: string, filters: BoardSnapshotFilters) {
  return workspaceKeys.boardSnapshot(boardId, boardFilterKey(filters));
}

export function fetchBoardPresence(
  organizationId: string,
  boardId: string,
): Promise<PresenceUser[]> {
  return authenticatedRequest<{ users: PresenceUser[] }>(
    organizationId,
    `/api/v1/boards/${boardId}/presence`,
  ).then((response) => response.users);
}

export function createList(
  organizationId: string,
  boardId: string,
  input: CreateListInput,
): Promise<WorkspaceList> {
  return authenticatedRequest<{ list: WorkspaceList }>(
    organizationId,
    `/api/v1/boards/${boardId}/lists`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.list);
}

export function updateList(
  organizationId: string,
  listId: string,
  input: CreateListInput,
): Promise<WorkspaceList> {
  return authenticatedRequest<{ list: WorkspaceList }>(organizationId, `/api/v1/lists/${listId}`, {
    method: "PATCH",
    body: input,
  }).then((response) => response.list);
}

export function archiveList(organizationId: string, listId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/lists/${listId}`, {
    method: "DELETE",
  });
}

export function moveList(
  organizationId: string,
  listId: string,
  input: MoveListInput,
): Promise<WorkspaceList> {
  return authenticatedRequest<{ list: WorkspaceList }>(
    organizationId,
    `/api/v1/lists/${listId}/move`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.list);
}

export function createCard(
  organizationId: string,
  listId: string,
  input: CreateCardInput,
): Promise<WorkspaceCard> {
  return authenticatedRequest<{ card: WorkspaceCard }>(
    organizationId,
    `/api/v1/lists/${listId}/cards`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.card);
}

export function updateCard(
  organizationId: string,
  cardId: string,
  input: UpdateCardInput,
): Promise<WorkspaceCard> {
  return authenticatedRequest<{ card: WorkspaceCard }>(organizationId, `/api/v1/cards/${cardId}`, {
    method: "PATCH",
    body: input,
  }).then((response) => response.card);
}

export function deleteCard(organizationId: string, cardId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/cards/${cardId}`, {
    method: "DELETE",
  });
}

export function moveCard(
  organizationId: string,
  cardId: string,
  input: MoveCardInput,
): Promise<WorkspaceCard> {
  return authenticatedRequest<{ card: WorkspaceCard }>(
    organizationId,
    `/api/v1/cards/${cardId}/move`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.card);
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

export function fetchCardDetail(organizationId: string, cardId: string): Promise<CardDetail> {
  return authenticatedRequest<{ card: CardDetail }>(organizationId, `/api/v1/cards/${cardId}`).then(
    (response) => response.card,
  );
}

export function setCardAssignees(
  organizationId: string,
  cardId: string,
  userIds: string[],
): Promise<CardDetail> {
  return authenticatedRequest<{ card: CardDetail }>(
    organizationId,
    `/api/v1/cards/${cardId}/assignees`,
    {
      method: "PUT",
      body: { userIds },
    },
  ).then((response) => response.card);
}

export function fetchBoardLabels(
  organizationId: string,
  boardId: string,
): Promise<WorkspaceLabel[]> {
  return authenticatedRequest<{ labels: WorkspaceLabel[] }>(
    organizationId,
    `/api/v1/boards/${boardId}/labels`,
  ).then((response) => response.labels);
}

export function createLabel(
  organizationId: string,
  boardId: string,
  input: CreateLabelInput,
): Promise<WorkspaceLabel> {
  return authenticatedRequest<{ label: WorkspaceLabel }>(
    organizationId,
    `/api/v1/boards/${boardId}/labels`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.label);
}

export function updateLabel(
  organizationId: string,
  labelId: string,
  input: UpdateLabelInput,
): Promise<WorkspaceLabel> {
  return authenticatedRequest<{ label: WorkspaceLabel }>(
    organizationId,
    `/api/v1/labels/${labelId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.label);
}

export function deleteLabel(organizationId: string, labelId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/labels/${labelId}`, {
    method: "DELETE",
  });
}

export function assignCardLabel(
  organizationId: string,
  cardId: string,
  labelId: string,
): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/cards/${cardId}/labels/${labelId}`, {
    method: "POST",
  });
}

export function unassignCardLabel(
  organizationId: string,
  cardId: string,
  labelId: string,
): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/cards/${cardId}/labels/${labelId}`, {
    method: "DELETE",
  });
}

export function createChecklistItem(
  organizationId: string,
  cardId: string,
  input: CreateChecklistItemInput,
): Promise<ChecklistItem> {
  return authenticatedRequest<{ item: ChecklistItem }>(
    organizationId,
    `/api/v1/cards/${cardId}/checklist-items`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.item);
}

export function updateChecklistItem(
  organizationId: string,
  itemId: string,
  input: UpdateChecklistItemInput,
): Promise<ChecklistItem> {
  return authenticatedRequest<{ item: ChecklistItem }>(
    organizationId,
    `/api/v1/checklist-items/${itemId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.item);
}

export function deleteChecklistItem(organizationId: string, itemId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/checklist-items/${itemId}`, {
    method: "DELETE",
  });
}

export function moveChecklistItem(
  organizationId: string,
  itemId: string,
  input: MoveListInput,
): Promise<ChecklistItem> {
  return authenticatedRequest<{ item: ChecklistItem }>(
    organizationId,
    `/api/v1/checklist-items/${itemId}/move`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.item);
}

export function createSubtask(
  organizationId: string,
  cardId: string,
  input: CreateSubtaskInput,
): Promise<CardSubtask> {
  return authenticatedRequest<{ subtask: CardSubtask }>(
    organizationId,
    `/api/v1/cards/${cardId}/subtasks`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.subtask);
}

export function updateSubtask(
  organizationId: string,
  subtaskId: string,
  input: UpdateSubtaskInput,
): Promise<CardSubtask> {
  return authenticatedRequest<{ subtask: CardSubtask }>(
    organizationId,
    `/api/v1/subtasks/${subtaskId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.subtask);
}

export function deleteSubtask(organizationId: string, subtaskId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/subtasks/${subtaskId}`, {
    method: "DELETE",
  });
}

export function fetchComments(organizationId: string, cardId: string): Promise<WorkspaceComment[]> {
  return authenticatedRequest<{ comments: WorkspaceComment[] }>(
    organizationId,
    `/api/v1/cards/${cardId}/comments`,
  ).then((response) => response.comments);
}

export function createComment(
  organizationId: string,
  cardId: string,
  input: CreateCommentInput,
): Promise<WorkspaceComment> {
  return authenticatedRequest<{ comment: WorkspaceComment }>(
    organizationId,
    `/api/v1/cards/${cardId}/comments`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.comment);
}

export function updateComment(
  organizationId: string,
  commentId: string,
  input: UpdateCommentInput,
): Promise<WorkspaceComment> {
  return authenticatedRequest<{ comment: WorkspaceComment }>(
    organizationId,
    `/api/v1/comments/${commentId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.comment);
}

export function deleteComment(organizationId: string, commentId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/comments/${commentId}`, {
    method: "DELETE",
  });
}

export function fetchAttachments(
  organizationId: string,
  cardId: string,
): Promise<WorkspaceAttachment[]> {
  return authenticatedRequest<{ attachments: WorkspaceAttachment[] }>(
    organizationId,
    `/api/v1/cards/${cardId}/attachments`,
  ).then((response) => response.attachments);
}

export function presignAttachment(
  organizationId: string,
  cardId: string,
  input: PresignAttachmentInput,
): Promise<PresignedAttachment> {
  return authenticatedRequest<PresignedAttachment>(
    organizationId,
    `/api/v1/cards/${cardId}/attachments/presign`,
    {
      method: "POST",
      body: input,
    },
  );
}

export function completeAttachment(
  organizationId: string,
  cardId: string,
  attachmentId: string,
): Promise<WorkspaceAttachment> {
  return authenticatedRequest<{ attachment: WorkspaceAttachment }>(
    organizationId,
    `/api/v1/cards/${cardId}/attachments/complete`,
    {
      method: "POST",
      body: { attachmentId },
    },
  ).then((response) => response.attachment);
}

export function fetchAttachmentDownload(
  organizationId: string,
  attachmentId: string,
): Promise<AttachmentDownload> {
  return authenticatedRequest<AttachmentDownload>(
    organizationId,
    `/api/v1/attachments/${attachmentId}/download`,
  );
}

export function deleteAttachment(organizationId: string, attachmentId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

export function fetchCardActivities(
  organizationId: string,
  cardId: string,
  input: { limit: number; cursor?: string },
): Promise<ActivityPage> {
  const params = new URLSearchParams({ limit: String(input.limit) });

  if (input.cursor) {
    params.set("cursor", input.cursor);
  }

  return authenticatedRequest<ActivityPage>(
    organizationId,
    `/api/v1/cards/${cardId}/activities?${params.toString()}`,
  );
}

export function fetchProjectCustomFields(
  organizationId: string,
  projectId: string,
): Promise<WorkspaceCustomField[]> {
  return authenticatedRequest<{ customFields: WorkspaceCustomField[] }>(
    organizationId,
    `/api/v1/projects/${projectId}/custom-fields`,
  ).then((response) => response.customFields);
}

export function createCustomField(
  organizationId: string,
  projectId: string,
  input: CreateCustomFieldInput,
): Promise<WorkspaceCustomField> {
  return authenticatedRequest<{ customField: WorkspaceCustomField }>(
    organizationId,
    `/api/v1/projects/${projectId}/custom-fields`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.customField);
}

export function updateCustomField(
  organizationId: string,
  fieldId: string,
  input: UpdateCustomFieldInput,
): Promise<WorkspaceCustomField> {
  return authenticatedRequest<{ customField: WorkspaceCustomField }>(
    organizationId,
    `/api/v1/custom-fields/${fieldId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.customField);
}

export function deleteCustomField(organizationId: string, fieldId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/custom-fields/${fieldId}`, {
    method: "DELETE",
  });
}

export function setCardCustomFieldValue(
  organizationId: string,
  cardId: string,
  fieldId: string,
  value: string | number,
): Promise<CardCustomField> {
  return authenticatedRequest<{ customField: CardCustomField }>(
    organizationId,
    `/api/v1/cards/${cardId}/custom-fields/${fieldId}`,
    {
      method: "PUT",
      body: { value },
    },
  ).then((response) => response.customField);
}

export function clearCardCustomFieldValue(
  organizationId: string,
  cardId: string,
  fieldId: string,
): Promise<void> {
  return authenticatedRequest<void>(
    organizationId,
    `/api/v1/cards/${cardId}/custom-fields/${fieldId}`,
    { method: "DELETE" },
  );
}

export function fetchViewFilters(
  organizationId: string,
  projectId: string,
): Promise<ViewFiltersMetadata> {
  return authenticatedRequest<ViewFiltersMetadata>(
    organizationId,
    `/api/v1/projects/${projectId}/views/filters`,
  );
}

function appendViewFilters(params: URLSearchParams, filters: ViewQueryFilters): void {
  if (filters.assignee.length > 0) {
    params.set("assignee", filters.assignee.join(","));
  }

  if (filters.label.length > 0) {
    params.set("label", filters.label.join(","));
  }

  if (filters.due !== undefined) {
    params.set("due", filters.due);
  }

  if (Object.keys(filters.custom).length > 0) {
    const sorted = Object.fromEntries(
      Object.entries(filters.custom).sort(([left], [right]) => left.localeCompare(right)),
    );

    params.set("custom", JSON.stringify(sorted));
  }
}

export function fetchListView(
  organizationId: string,
  projectId: string,
  input: ListViewInput,
): Promise<ViewListPage> {
  const params = new URLSearchParams({
    sort: input.sort,
    direction: input.direction,
    limit: String(input.limit ?? 50),
    timezone: input.timezone,
  });

  appendViewFilters(params, input.filters);

  if (input.cursor) {
    params.set("cursor", input.cursor);
  }

  return authenticatedRequest<ViewListPage>(
    organizationId,
    `/api/v1/projects/${projectId}/views/list?${params.toString()}`,
  );
}

export function fetchCalendarView(
  organizationId: string,
  projectId: string,
  input: CalendarViewInput,
): Promise<ViewCalendarPage> {
  const params = new URLSearchParams({
    from: input.from,
    to: input.to,
    timezone: input.timezone,
  });

  appendViewFilters(params, input.filters);

  return authenticatedRequest<ViewCalendarPage>(
    organizationId,
    `/api/v1/projects/${projectId}/views/calendar?${params.toString()}`,
  );
}

export function fetchSprints(
  organizationId: string,
  projectId: string,
): Promise<WorkspaceSprint[]> {
  return authenticatedRequest<{ sprints: WorkspaceSprint[] }>(
    organizationId,
    `/api/v1/projects/${projectId}/sprints`,
  ).then((response) => response.sprints);
}

export function createSprint(
  organizationId: string,
  projectId: string,
  input: CreateSprintInput,
): Promise<WorkspaceSprint> {
  return authenticatedRequest<{ sprint: WorkspaceSprint }>(
    organizationId,
    `/api/v1/projects/${projectId}/sprints`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.sprint);
}

export function updateSprint(
  organizationId: string,
  sprintId: string,
  input: UpdateSprintInput,
): Promise<WorkspaceSprint> {
  return authenticatedRequest<{ sprint: WorkspaceSprint }>(
    organizationId,
    `/api/v1/sprints/${sprintId}`,
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.sprint);
}

export function deleteSprint(organizationId: string, sprintId: string): Promise<void> {
  return authenticatedRequest<void>(organizationId, `/api/v1/sprints/${sprintId}`, {
    method: "DELETE",
  });
}

export function startSprint(
  organizationId: string,
  sprintId: string,
  input: StartSprintInput,
): Promise<WorkspaceSprint> {
  return authenticatedRequest<{ sprint: WorkspaceSprint }>(
    organizationId,
    `/api/v1/sprints/${sprintId}/start`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.sprint);
}

export function completeSprint(
  organizationId: string,
  sprintId: string,
  input: CompleteSprintInput,
): Promise<WorkspaceSprint> {
  return authenticatedRequest<{ sprint: WorkspaceSprint }>(
    organizationId,
    `/api/v1/sprints/${sprintId}/complete`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.sprint);
}

export function fetchSprintBoard(
  organizationId: string,
  sprintId: string,
): Promise<SprintBoardData> {
  return authenticatedRequest<{ board: SprintBoardData }>(
    organizationId,
    `/api/v1/sprints/${sprintId}/board`,
  ).then((response) => response.board);
}

export function fetchBacklog(organizationId: string, projectId: string): Promise<BacklogCard[]> {
  return authenticatedRequest<{ cards: BacklogCard[] }>(
    organizationId,
    `/api/v1/projects/${projectId}/backlog`,
  ).then((response) => response.cards);
}

export function assignCardToSprint(
  organizationId: string,
  cardId: string,
  sprintId: string,
): Promise<WorkspaceCard> {
  return authenticatedRequest<{ card: WorkspaceCard }>(
    organizationId,
    `/api/v1/cards/${cardId}/sprint`,
    {
      method: "POST",
      body: { sprintId },
    },
  ).then((response) => response.card);
}

export function moveCardToBacklog(organizationId: string, cardId: string): Promise<WorkspaceCard> {
  return authenticatedRequest<{ card: WorkspaceCard }>(
    organizationId,
    `/api/v1/cards/${cardId}/backlog`,
    { method: "POST", body: {} },
  ).then((response) => response.card);
}

export function reorderBacklogCard(
  organizationId: string,
  cardId: string,
  input: BacklogMoveInput,
): Promise<WorkspaceCard> {
  return authenticatedRequest<{ card: WorkspaceCard }>(
    organizationId,
    `/api/v1/cards/${cardId}/backlog/move`,
    {
      method: "POST",
      body: input,
    },
  ).then((response) => response.card);
}

export function fetchSprintActivities(
  organizationId: string,
  sprintId: string,
  input: { limit: number; cursor?: string },
): Promise<ActivityPage> {
  const params = new URLSearchParams({ limit: String(input.limit) });

  if (input.cursor) {
    params.set("cursor", input.cursor);
  }

  return authenticatedRequest<ActivityPage>(
    organizationId,
    `/api/v1/sprints/${sprintId}/activities?${params.toString()}`,
  );
}
