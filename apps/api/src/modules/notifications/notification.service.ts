import { AppError } from "../../lib/app-error.js";
import { localeOrDefault } from "../../lib/email-templates.js";

import type {
  NotificationTypeValue,
  NotificationPreferenceInput,
  NotificationQuery,
  NotificationPreferenceUpdate,
} from "../../lib/contracts/notifications.js";
import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { NotificationEmailJob } from "../../lib/email-queue.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type {
  NotificationCursorRecord,
  NotificationPreferenceRecord,
  NotificationRecord,
  NotificationServiceRepository,
} from "./notification.repository.js";
import type { Prisma } from "@prisma/client";

export interface NotificationView extends NotificationRecord {
  targetAvailable: boolean;
}

export interface NotificationPage {
  notifications: NotificationView[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface NotificationEmailSender {
  enqueue(job: NotificationEmailJob): Promise<boolean>;
}

export interface NotificationServiceDeps {
  repository: NotificationServiceRepository;
  events?: DomainEventPublisher;
  email?: NotificationEmailSender;
  now?: () => Date;
}

export interface CreateNotificationInput {
  tenant: TenantContext;
  actorId: string;
  userId: string;
  type: NotificationTypeValue;
  title: string;
  body: string;
  data: Record<string, unknown>;
  dedupeKey: string;
  email: {
    template: NotificationTypeValue;
    variables: {
      actorName: string;
      cardTitle: string;
      boardName: string;
      url: string;
      dueDate?: string;
      sprintName?: string;
      sprintEvent?: "started" | "completed" | "moved";
    };
  };
}

export interface NotificationService {
  list(tenant: TenantContext, userId: string, query: NotificationQuery): Promise<NotificationPage>;
  markRead(
    tenant: TenantContext,
    userId: string,
    notificationId: string,
  ): Promise<NotificationView>;
  markAllRead(tenant: TenantContext, userId: string): Promise<number>;
  unreadCount(tenant: TenantContext, userId: string): Promise<number>;
  listPreferences(userId: string): Promise<NotificationPreferenceRecord[]>;
  updatePreferences(
    userId: string,
    input: NotificationPreferenceInput,
  ): Promise<NotificationPreferenceRecord[]>;
  createForUser(input: CreateNotificationInput): Promise<NotificationView | null>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalidCursor(): AppError {
  return new AppError(400, "Validation Error", "The notification cursor is invalid.", {
    code: "INVALID_CURSOR",
    errors: [{ path: "cursor", message: "Use the cursor returned by the previous page." }],
  });
}

export function encodeNotificationCursor(cursor: NotificationCursorRecord): string {
  return Buffer.from(`${cursor.createdAt.toISOString()}|${cursor.id}`).toString("base64url");
}

export function decodeNotificationCursor(
  value: string | undefined,
): NotificationCursorRecord | undefined {
  if (value === undefined) {
    return undefined;
  }

  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");
    const separator = decoded.lastIndexOf("|");

    if (separator <= 0) {
      throw invalidCursor();
    }

    const createdAt = new Date(decoded.slice(0, separator));
    const id = decoded.slice(separator + 1);

    if (Number.isNaN(createdAt.getTime()) || !UUID_PATTERN.test(id)) {
      throw invalidCursor();
    }

    return { createdAt, id };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw invalidCursor();
  }
}

function stringField(data: unknown, key: string): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return null;
  }

  const value = (data as Record<string, unknown>)[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

function paginate(
  rows: NotificationRecord[],
  limit: number,
): {
  rows: NotificationRecord[];
  nextCursor: string | null;
} {
  const hasMore = rows.length > limit;
  const notifications = hasMore ? rows.slice(0, limit) : rows;
  const last = notifications.at(-1);

  return {
    rows: notifications,
    nextCursor:
      hasMore && last !== undefined
        ? encodeNotificationCursor({ createdAt: last.createdAt, id: last.id })
        : null,
  };
}

export function createNotificationService(deps: NotificationServiceDeps): NotificationService {
  const now = deps.now ?? (() => new Date());

  async function annotate(
    tenant: TenantContext,
    rows: NotificationRecord[],
  ): Promise<NotificationView[]> {
    const boardIds = [
      ...new Set(rows.map((row) => stringField(row.data, "boardId")).filter(Boolean)),
    ] as string[];
    const cardIds = [
      ...new Set(rows.map((row) => stringField(row.data, "cardId")).filter(Boolean)),
    ] as string[];
    const available = await deps.repository.findTargetAvailability(tenant, { boardIds, cardIds });
    const boards = new Set(available.boardIds);
    const cards = new Set(available.cardIds);

    return rows.map((row) => {
      const boardId = stringField(row.data, "boardId");
      const cardId = stringField(row.data, "cardId");
      const targetAvailable =
        boardId === null ? true : boards.has(boardId) && (cardId === null || cards.has(cardId));

      return { ...row, targetAvailable };
    });
  }

  async function loadView(
    tenant: TenantContext,
    userId: string,
    notificationId: string,
  ): Promise<NotificationView> {
    const notification = await deps.repository.markRead(tenant, userId, notificationId, now());

    if (notification === null) {
      throw new AppError(404, "Not Found", "The notification was not found.");
    }

    const [view] = await annotate(tenant, [notification]);

    if (view === undefined) {
      throw new AppError(404, "Not Found", "The notification was not found.");
    }

    return view;
  }

  return {
    async list(tenant, userId, query) {
      const [rows, unreadCount] = await Promise.all([
        deps.repository.list(tenant, userId, {
          limit: query.limit,
          filter: query.filter,
          cursor: decodeNotificationCursor(query.cursor),
        }),
        deps.repository.unreadCount(tenant, userId),
      ]);
      const page = paginate(rows, query.limit);

      return {
        notifications: await annotate(tenant, page.rows),
        nextCursor: page.nextCursor,
        unreadCount,
      };
    },

    markRead(tenant, userId, notificationId) {
      return loadView(tenant, userId, notificationId);
    },

    markAllRead(tenant, userId) {
      return deps.repository.markAllRead(tenant, userId, now());
    },

    unreadCount(tenant, userId) {
      return deps.repository.unreadCount(tenant, userId);
    },

    listPreferences(userId) {
      return deps.repository.ensurePreferences(userId);
    },

    async updatePreferences(userId, input) {
      await deps.repository.ensurePreferences(userId);
      const updates: NotificationPreferenceUpdate[] = input.preferences.map((preference) => ({
        type: preference.type,
        ...(preference.inApp !== undefined ? { inApp: preference.inApp } : {}),
        ...(preference.email !== undefined ? { email: preference.email } : {}),
      }));

      return deps.repository.updatePreferences(userId, updates);
    },

    async createForUser(input) {
      const preference = await deps.repository.findPreference(input.userId, input.type);
      const inApp = preference?.inApp ?? true;
      const emailEnabled = preference?.email ?? true;

      if (!inApp && !emailEnabled) {
        return null;
      }

      const contact = await deps.repository.findUserContact(input.userId);

      if (contact === null) {
        return null;
      }

      const notification = inApp
        ? await deps.repository.create({
            tenant: input.tenant,
            userId: input.userId,
            type: input.type,
            title: input.title,
            body: input.body,
            data: input.data as Prisma.InputJsonValue,
            dedupeKey: input.dedupeKey,
            createdAt: now(),
          })
        : null;

      if (inApp && notification === null) {
        return null;
      }

      if (emailEnabled) {
        await deps.email?.enqueue({
          to: contact.email,
          template: input.email.template,
          locale: localeOrDefault(contact.locale),
          idempotencyKey: `${input.dedupeKey}:email`,
          variables: input.email.variables,
        });
      }

      if (notification === null) {
        return null;
      }

      deps.events?.publish({
        name: "notification.created",
        organizationId: input.tenant.organizationId,
        actorId: input.actorId,
        occurredAt: notification.createdAt,
        payload: {
          entityId: notification.id,
          notificationId: notification.id,
          version: notification.createdAt.toISOString(),
          userId: input.userId,
          type: input.type,
          title: input.title,
          boardId: stringField(input.data, "boardId"),
          cardId: stringField(input.data, "cardId"),
        },
        dedupeKey: `notification.created:${notification.id}`,
      });

      const [view] = await annotate(input.tenant, [notification]);

      return view ?? null;
    },
  };
}
