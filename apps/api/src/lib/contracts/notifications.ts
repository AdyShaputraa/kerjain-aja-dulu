import { z } from "../zod.js";

export const NOTIFICATION_TYPES = [
  "mention",
  "assignment",
  "comment",
  "due_date",
  "sprint",
] as const;
export const NOTIFICATION_LIMIT_MAX = 50;
export const NOTIFICATION_LIMIT_DEFAULT = 20;
export const NOTIFICATION_FILTERS = ["all", "unread"] as const;

export type NotificationTypeValue = (typeof NOTIFICATION_TYPES)[number];
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);

export const notificationDataSchema = z
  .object({
    boardId: z.uuid().optional(),
    projectId: z.uuid().optional(),
    sprintId: z.uuid().optional(),
    sprintName: z.string().optional(),
    cardId: z.uuid().optional(),
    actorId: z.uuid().optional(),
    actorName: z.string().optional(),
    cardTitle: z.string().optional(),
    boardName: z.string().optional(),
    dueDate: z.string().optional(),
  })
  .catchall(z.unknown());

export const notificationSchema = z.object({
  id: z.uuid(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  data: notificationDataSchema,
  readAt: z.string().nullable(),
  createdAt: z.string(),
  targetAvailable: z.boolean(),
});

export const notificationParamsSchema = z.object({
  notificationId: z.uuid("Notification id must be a valid UUID."),
});

export const notificationQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(NOTIFICATION_LIMIT_MAX)
    .default(NOTIFICATION_LIMIT_DEFAULT),
  cursor: z.string().min(1).max(512).optional(),
  filter: z.enum(NOTIFICATION_FILTERS).default("all"),
});

export const notificationListResponseSchema = z.object({
  notifications: z.array(notificationSchema),
  nextCursor: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
});

export const notificationResponseSchema = z.object({
  notification: notificationSchema,
});

export const unreadCountResponseSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const markAllReadResponseSchema = z.object({
  updated: z.number().int().nonnegative(),
  unreadCount: z.literal(0),
});

export const notificationPreferenceSchema = z.object({
  type: notificationTypeSchema,
  inApp: z.boolean(),
  email: z.boolean(),
  updatedAt: z.string(),
});

export const notificationPreferencesResponseSchema = z.object({
  preferences: z.array(notificationPreferenceSchema),
});

export const notificationPreferenceUpdateSchema = z
  .object({
    type: notificationTypeSchema,
    inApp: z.boolean().optional(),
    email: z.boolean().optional(),
  })
  .refine((value) => value.inApp !== undefined || value.email !== undefined, {
    message: "Provide inApp or email to update.",
  });

export const updateNotificationPreferencesRequestSchema = z.object({
  preferences: z
    .array(notificationPreferenceUpdateSchema)
    .min(1, "Provide at least one preference.")
    .max(NOTIFICATION_TYPES.length)
    .refine(
      (preferences) =>
        new Set(preferences.map((preference) => preference.type)).size === preferences.length,
      { message: "Each notification type can appear only once." },
    ),
});

export type NotificationQuery = z.infer<typeof notificationQuerySchema>;
export type NotificationPreferenceUpdate = z.infer<typeof notificationPreferenceUpdateSchema>;
export type NotificationPreferenceInput = z.infer<
  typeof updateNotificationPreferencesRequestSchema
>;
