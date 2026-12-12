import {
  notificationDataSchema,
  notificationParamsSchema,
  notificationQuerySchema,
  updateNotificationPreferencesRequestSchema,
} from "../../lib/contracts/notifications.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { NotificationPreferenceRecord } from "./notification.repository.js";
import type { NotificationView, NotificationService } from "./notification.service.js";
import type { Request, Response } from "express";

function publicNotification(notification: NotificationView) {
  return {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    data: notificationDataSchema.parse(notification.data),
    readAt: notification.readAt?.toISOString() ?? null,
    createdAt: notification.createdAt.toISOString(),
    targetAvailable: notification.targetAvailable,
  };
}

function publicPreference(preference: NotificationPreferenceRecord) {
  return {
    type: preference.type,
    inApp: preference.inApp,
    email: preference.email,
    updatedAt: preference.updatedAt.toISOString(),
  };
}

export interface NotificationController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  markRead(context: AuthContext, request: Request, response: Response): Promise<void>;
  markAllRead(context: AuthContext, request: Request, response: Response): Promise<void>;
  unreadCount(context: AuthContext, request: Request, response: Response): Promise<void>;
  listPreferences(context: AuthContext, request: Request, response: Response): Promise<void>;
  updatePreferences(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createNotificationController(service: NotificationService): NotificationController {
  return {
    async list(context, request, response) {
      const query = notificationQuerySchema.parse(request.query);
      const page = await service.list(context.tenant, context.userId, query);

      response.status(200).json({
        notifications: page.notifications.map(publicNotification),
        nextCursor: page.nextCursor,
        unreadCount: page.unreadCount,
      });
    },

    async markRead(context, request, response) {
      const { notificationId } = notificationParamsSchema.parse(request.params);
      const notification = await service.markRead(context.tenant, context.userId, notificationId);

      response.status(200).json({ notification: publicNotification(notification) });
    },

    async markAllRead(context, _request, response) {
      const updated = await service.markAllRead(context.tenant, context.userId);

      response.status(200).json({ updated, unreadCount: 0 });
    },

    async unreadCount(context, _request, response) {
      const unreadCount = await service.unreadCount(context.tenant, context.userId);

      response.status(200).json({ unreadCount });
    },

    async listPreferences(context, _request, response) {
      const preferences = await service.listPreferences(context.userId);

      response.status(200).json({ preferences: preferences.map(publicPreference) });
    },

    async updatePreferences(context, request, response) {
      const input = updateNotificationPreferencesRequestSchema.parse(request.body);
      const preferences = await service.updatePreferences(context.userId, input);

      response.status(200).json({ preferences: preferences.map(publicPreference) });
    },
  };
}
