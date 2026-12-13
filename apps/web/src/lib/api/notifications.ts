import { authenticatedRequest, type NotificationFilter } from "@/lib/api/workspace";

export type NotificationType = "mention" | "assignment" | "comment" | "due_date" | "sprint";

export interface NotificationData {
  boardId?: string;
  projectId?: string;
  sprintId?: string;
  sprintName?: string;
  cardId?: string;
  actorId?: string;
  actorName?: string;
  cardTitle?: string;
  boardName?: string;
  dueDate?: string;
  url?: string;
}

export interface WorkspaceNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: NotificationData;
  readAt: string | null;
  createdAt: string;
  targetAvailable: boolean;
}

export interface NotificationPage {
  notifications: WorkspaceNotification[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface NotificationPreference {
  type: NotificationType;
  inApp: boolean;
  email: boolean;
  updatedAt: string;
}

export interface NotificationPreferenceUpdate {
  type: NotificationType;
  inApp?: boolean;
  email?: boolean;
}

export interface FetchNotificationsInput {
  filter: NotificationFilter;
  cursor?: string;
  limit?: number;
}

export function fetchNotifications(
  organizationId: string,
  input: FetchNotificationsInput,
): Promise<NotificationPage> {
  const params = new URLSearchParams({
    filter: input.filter,
    limit: String(input.limit ?? 20),
  });

  if (input.cursor) {
    params.set("cursor", input.cursor);
  }

  return authenticatedRequest<NotificationPage>(
    organizationId,
    `/api/v1/notifications?${params.toString()}`,
  );
}

export function fetchUnreadCount(organizationId: string): Promise<number> {
  return authenticatedRequest<{ unreadCount: number }>(
    organizationId,
    "/api/v1/notifications/unread-count",
  ).then((response) => response.unreadCount);
}

export function markNotificationRead(
  organizationId: string,
  notificationId: string,
): Promise<WorkspaceNotification> {
  return authenticatedRequest<{ notification: WorkspaceNotification }>(
    organizationId,
    `/api/v1/notifications/${notificationId}/read`,
    { method: "POST" },
  ).then((response) => response.notification);
}

export function markAllNotificationsRead(
  organizationId: string,
): Promise<{ updated: number; unreadCount: 0 }> {
  return authenticatedRequest<{ updated: number; unreadCount: 0 }>(
    organizationId,
    "/api/v1/notifications/read-all",
    { method: "POST" },
  );
}

export function fetchNotificationPreferences(
  organizationId: string,
): Promise<NotificationPreference[]> {
  return authenticatedRequest<{ preferences: NotificationPreference[] }>(
    organizationId,
    "/api/v1/notification-preferences",
  ).then((response) => response.preferences);
}

export function updateNotificationPreferences(
  organizationId: string,
  preferences: NotificationPreferenceUpdate[],
): Promise<NotificationPreference[]> {
  return authenticatedRequest<{ preferences: NotificationPreference[] }>(
    organizationId,
    "/api/v1/notification-preferences",
    {
      method: "PATCH",
      body: { preferences },
    },
  ).then((response) => response.preferences);
}
