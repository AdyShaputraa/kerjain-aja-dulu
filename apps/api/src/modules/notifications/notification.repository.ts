import { NOTIFICATION_TYPES } from "../../lib/contracts/notifications.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type {
  NotificationFilter,
  NotificationPreferenceUpdate,
  NotificationTypeValue,
} from "../../lib/contracts/notifications.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { NotificationType, Prisma } from "@prisma/client";

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Prisma.JsonValue;
  readAt: Date | null;
  createdAt: Date;
}

export interface NotificationCursorRecord {
  createdAt: Date;
  id: string;
}

export interface NotificationPageOptions {
  limit: number;
  cursor?: NotificationCursorRecord;
  filter: NotificationFilter;
}

export interface NotificationPreferenceRecord {
  type: NotificationType;
  inApp: boolean;
  email: boolean;
  updatedAt: Date;
}

export interface CreateNotificationRecordInput {
  tenant: TenantContext;
  userId: string;
  type: NotificationTypeValue;
  title: string;
  body: string;
  data: Prisma.InputJsonValue;
  dedupeKey: string;
  createdAt: Date;
}

export interface NotificationTargetAvailability {
  boardIds: string[];
  cardIds: string[];
}

export interface NotificationUserContact {
  id: string;
  email: string;
  name: string | null;
  locale: string;
}

export interface NotificationCardContext {
  cardId: string;
  title: string;
  boardId: string;
  boardName: string;
  projectId: string;
  listArchivedAt: Date | null;
  assignees: string[];
}

export interface NotificationSprintContext {
  sprintId: string;
  name: string;
  projectId: string;
  projectName: string;
  assignees: string[];
}

export interface NotificationDueSoonCard {
  cardId: string;
  title: string;
  dueDate: Date;
  boardId: string;
  boardName: string;
  projectId: string;
  organizationId: string;
  organizationTimezone: string;
  assignees: NotificationUserContact[];
}

export interface NotificationServiceRepository {
  list(
    tenant: TenantContext,
    userId: string,
    options: NotificationPageOptions,
  ): Promise<NotificationRecord[]>;
  unreadCount(tenant: TenantContext, userId: string): Promise<number>;
  markRead(
    tenant: TenantContext,
    userId: string,
    notificationId: string,
    readAt: Date,
  ): Promise<NotificationRecord | null>;
  markAllRead(tenant: TenantContext, userId: string, readAt: Date): Promise<number>;
  create(input: CreateNotificationRecordInput): Promise<NotificationRecord | null>;
  findTargetAvailability(
    tenant: TenantContext,
    target: NotificationTargetAvailability,
  ): Promise<{ boardIds: string[]; cardIds: string[] }>;
  ensurePreferences(userId: string): Promise<NotificationPreferenceRecord[]>;
  updatePreferences(
    userId: string,
    updates: NotificationPreferenceUpdate[],
  ): Promise<NotificationPreferenceRecord[]>;
  findPreference(
    userId: string,
    type: NotificationTypeValue,
  ): Promise<NotificationPreferenceRecord | null>;
  findUserContact(userId: string): Promise<NotificationUserContact | null>;
  findCardContext(tenant: TenantContext, cardId: string): Promise<NotificationCardContext | null>;
  findSprintContext(
    tenant: TenantContext,
    sprintId: string,
  ): Promise<NotificationSprintContext | null>;
  findMembershipRole(tenant: TenantContext, userId: string): Promise<string | null>;
  listDueSoonCandidates(from: Date, to: Date): Promise<NotificationDueSoonCard[]>;
}

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  data: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

function cursorWhere(cursor: NotificationCursorRecord | undefined): Prisma.NotificationWhereInput {
  if (!cursor) {
    return {};
  }

  return {
    OR: [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ],
  };
}

function preferenceSelect(preference: {
  type: NotificationType;
  inApp: boolean;
  email: boolean;
  updatedAt: Date;
}): NotificationPreferenceRecord {
  return {
    type: preference.type,
    inApp: preference.inApp,
    email: preference.email,
    updatedAt: preference.updatedAt,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

export const notificationServiceRepository: NotificationServiceRepository = {
  list(tenant, userId, options) {
    return prisma.notification.findMany({
      where: {
        ...tenantWhere(tenant),
        userId,
        ...(options.filter === "unread" ? { readAt: null } : {}),
        ...cursorWhere(options.cursor),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: options.limit + 1,
      select: notificationSelect,
    });
  },

  unreadCount(tenant, userId) {
    return prisma.notification.count({
      where: {
        ...tenantWhere(tenant),
        userId,
        readAt: null,
      },
    });
  },

  async markRead(tenant, userId, notificationId, readAt) {
    await prisma.notification.updateMany({
      where: {
        id: notificationId,
        ...tenantWhere(tenant),
        userId,
        readAt: null,
      },
      data: { readAt },
    });

    return prisma.notification.findFirst({
      where: {
        id: notificationId,
        ...tenantWhere(tenant),
        userId,
      },
      select: notificationSelect,
    });
  },

  async markAllRead(tenant, userId, readAt) {
    const result = await prisma.notification.updateMany({
      where: {
        ...tenantWhere(tenant),
        userId,
        readAt: null,
      },
      data: { readAt },
    });

    return result.count;
  },

  async create(input) {
    try {
      return await prisma.notification.create({
        data: {
          organizationId: input.tenant.organizationId,
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: input.data,
          dedupeKey: input.dedupeKey,
          createdAt: input.createdAt,
        },
        select: notificationSelect,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null;
      }

      throw error;
    }
  },

  async findTargetAvailability(tenant, target) {
    const [boards, cards] = await Promise.all([
      target.boardIds.length === 0
        ? Promise.resolve([])
        : prisma.board.findMany({
            where: {
              id: { in: target.boardIds },
              ...tenantWhere(tenant),
              deletedAt: null,
              project: { deletedAt: null },
            },
            select: { id: true },
          }),
      target.cardIds.length === 0
        ? Promise.resolve([])
        : prisma.card.findMany({
            where: {
              id: { in: target.cardIds },
              ...tenantWhere(tenant),
              deletedAt: null,
              list: { archivedAt: null, board: { deletedAt: null } },
            },
            select: { id: true },
          }),
    ]);

    return {
      boardIds: boards.map((board) => board.id),
      cardIds: cards.map((card) => card.id),
    };
  },

  async ensurePreferences(userId) {
    await prisma.notificationPreference.createMany({
      data: NOTIFICATION_TYPES.map((type) => ({ userId, type })),
      skipDuplicates: true,
    });

    const preferences = await prisma.notificationPreference.findMany({
      where: { userId },
      select: { type: true, inApp: true, email: true, updatedAt: true },
      orderBy: { type: "asc" },
    });

    return preferences.map(preferenceSelect);
  },

  async updatePreferences(userId, updates) {
    await prisma.$transaction(
      updates.map((update) =>
        prisma.notificationPreference.upsert({
          where: { userId_type: { userId, type: update.type } },
          create: {
            userId,
            type: update.type,
            inApp: update.inApp ?? true,
            email: update.email ?? true,
          },
          update: {
            ...(update.inApp !== undefined ? { inApp: update.inApp } : {}),
            ...(update.email !== undefined ? { email: update.email } : {}),
          },
        }),
      ),
    );

    const preferences = await prisma.notificationPreference.findMany({
      where: { userId },
      select: { type: true, inApp: true, email: true, updatedAt: true },
      orderBy: { type: "asc" },
    });

    return preferences.map(preferenceSelect);
  },

  async findPreference(userId, type) {
    const preference = await prisma.notificationPreference.findUnique({
      where: { userId_type: { userId, type } },
      select: { type: true, inApp: true, email: true, updatedAt: true },
    });

    return preference ? preferenceSelect(preference) : null;
  },

  async findUserContact(userId) {
    return prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, name: true, locale: true },
    });
  },

  async findCardContext(tenant, cardId) {
    const card = await prisma.card.findFirst({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { board: { deletedAt: null } },
      },
      select: {
        id: true,
        title: true,
        boardId: true,
        list: { select: { archivedAt: true, board: { select: { name: true, projectId: true } } } },
        assignees: { select: { userId: true } },
      },
    });

    if (!card) {
      return null;
    }

    return {
      cardId: card.id,
      title: card.title,
      boardId: card.boardId,
      boardName: card.list.board.name,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
      assignees: card.assignees.map((assignee) => assignee.userId),
    };
  },

  async findSprintContext(tenant, sprintId) {
    const sprint = await prisma.sprint.findFirst({
      where: {
        id: sprintId,
        ...tenantWhere(tenant),
        project: { deletedAt: null },
      },
      select: {
        id: true,
        name: true,
        project: { select: { id: true, name: true } },
        cards: {
          where: { deletedAt: null, parentCardId: null },
          select: { assignees: { select: { userId: true } } },
        },
      },
    });

    if (!sprint) {
      return null;
    }

    return {
      sprintId: sprint.id,
      name: sprint.name,
      projectId: sprint.project.id,
      projectName: sprint.project.name,
      assignees: [
        ...new Set(
          sprint.cards.flatMap((card) => card.assignees.map((assignee) => assignee.userId)),
        ),
      ],
    };
  },

  async findMembershipRole(tenant, userId) {
    const membership = await prisma.membership.findFirst({
      where: {
        ...tenantWhere(tenant),
        userId,
        status: "active",
        user: { deletedAt: null },
      },
      select: { role: true },
    });

    return membership?.role ?? null;
  },

  async listDueSoonCandidates(from, to) {
    const cards = await prisma.card.findMany({
      where: {
        dueDate: { gte: from, lte: to },
        completedAt: null,
        deletedAt: null,
        isSubtask: false,
        list: { archivedAt: null, board: { deletedAt: null } },
        organization: { deletedAt: null },
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        boardId: true,
        organizationId: true,
        organization: { select: { timezone: true } },
        list: { select: { board: { select: { name: true, projectId: true } } } },
        assignees: {
          select: {
            user: {
              select: { id: true, email: true, name: true, locale: true, deletedAt: true },
            },
          },
        },
      },
      orderBy: { dueDate: "asc" },
    });

    return cards
      .filter((card) => card.dueDate !== null)
      .map((card) => ({
        cardId: card.id,
        title: card.title,
        dueDate: card.dueDate as Date,
        boardId: card.boardId,
        boardName: card.list.board.name,
        projectId: card.list.board.projectId,
        organizationId: card.organizationId,
        organizationTimezone: card.organization.timezone,
        assignees: card.assignees
          .map((assignee) => assignee.user)
          .filter(
            (user): user is NonNullable<typeof user> => user !== null && user.deletedAt === null,
          )
          .map((user) => ({
            id: user.id,
            email: user.email,
            name: user.name,
            locale: user.locale,
          })),
      }));
  },
};
