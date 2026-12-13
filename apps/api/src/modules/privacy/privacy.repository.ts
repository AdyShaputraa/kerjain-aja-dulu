import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { AccountDeletionStatus, DataExportStatus, Prisma } from "@prisma/client";

export interface PrivacyUserRecord {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string | null;
  locale: string;
  timezone: string;
  emailVerifiedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}

export interface DataExportRecord {
  id: string;
  organizationId: string;
  userId: string;
  status: DataExportStatus;
  storageKey: string | null;
  error: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccountDeletionRecord {
  id: string;
  organizationId: string;
  userId: string;
  requestedAt: Date;
  scheduledFor: Date;
  status: AccountDeletionStatus;
  reason: string | null;
  completedAt: Date | null;
}

export interface RetentionRecord {
  organizationId: string;
  activityDays: number;
  notificationDays: number;
  exportHours: number;
  updatedAt: Date;
}

export interface CleanupCandidatesRecord {
  activityCutoff: Date;
  notificationCutoff: Date;
  exportCutoff: Date;
  now: Date;
}

export interface CleanupCountsRecord {
  activitiesDeleted: number;
  notificationsDeleted: number;
  exportsDeleted: number;
  automationRunsDeleted: number;
  storageKeys: string[];
}

export interface PersonalDataRecord {
  exportedAt: string;
  profile: Record<string, unknown>;
  memberships: unknown[];
  preferences: unknown;
  projectsCreated: unknown[];
  cardsCreated: unknown[];
  cardAssignments: unknown[];
  comments: unknown[];
  activities: unknown[];
  notifications: unknown[];
  attachments: unknown[];
}

export interface PrivacyServiceRepository {
  findUser(userId: string): Promise<PrivacyUserRecord | null>;
  findUserByEmail(email: string): Promise<PrivacyUserRecord | null>;
  hasEnabledTotp(userId: string): Promise<boolean>;
  findTotpSecret(userId: string): Promise<string | null>;

  createExport(tenant: TenantContext, userId: string): Promise<DataExportRecord>;
  listExports(tenant: TenantContext, userId: string): Promise<DataExportRecord[]>;
  findExport(
    tenant: TenantContext,
    userId: string,
    exportId: string,
  ): Promise<DataExportRecord | null>;
  findExportById(exportId: string): Promise<DataExportRecord | null>;
  markExportProcessing(exportId: string): Promise<void>;
  markExportReady(exportId: string, storageKey: string, expiresAt: Date): Promise<DataExportRecord>;
  markExportFailed(exportId: string, error: string): Promise<void>;
  collectPersonalData(userId: string): Promise<PersonalDataRecord>;

  findPendingDeletion(userId: string): Promise<AccountDeletionRecord | null>;
  findLatestDeletion(userId: string): Promise<AccountDeletionRecord | null>;
  createDeletion(input: {
    tenant: TenantContext;
    userId: string;
    scheduledFor: Date;
    reason: string | null;
  }): Promise<AccountDeletionRecord>;
  cancelDeletion(tenant: TenantContext, userId: string): Promise<AccountDeletionRecord | null>;
  countActiveOwners(organizationId: string): Promise<number>;
  listActiveMemberships(userId: string): Promise<{ organizationId: string; role: string }[]>;
  markUserDeleted(userId: string, deletedAt: Date): Promise<void>;
  restoreUser(userId: string): Promise<void>;
  revokeSessions(userId: string): Promise<void>;
  anonymizeUser(userId: string, now: Date): Promise<void>;
  completeDeletion(tenant: TenantContext, deletionId: string, now: Date): Promise<void>;
  listDueDeletions(now: Date): Promise<AccountDeletionRecord[]>;

  getRetention(tenant: TenantContext): Promise<RetentionRecord>;
  updateRetention(
    tenant: TenantContext,
    input: { activityDays?: number; notificationDays?: number; exportHours?: number },
  ): Promise<RetentionRecord>;
  listRetention(): Promise<RetentionRecord[]>;
  listOrganizationIds(): Promise<string[]>;
  cleanup(tenant: TenantContext, input: CleanupCandidatesRecord): Promise<CleanupCountsRecord>;
}

const exportSelect = {
  id: true,
  organizationId: true,
  userId: true,
  status: true,
  storageKey: true,
  error: true,
  expiresAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DataExportSelect;

const deletionSelect = {
  id: true,
  organizationId: true,
  userId: true,
  requestedAt: true,
  scheduledFor: true,
  status: true,
  reason: true,
  completedAt: true,
} satisfies Prisma.AccountDeletionSelect;

const retentionSelect = {
  organizationId: true,
  activityDays: true,
  notificationDays: true,
  exportHours: true,
  updatedAt: true,
} satisfies Prisma.OrganizationRetentionSelect;

const userSelect = {
  id: true,
  email: true,
  name: true,
  passwordHash: true,
  locale: true,
  timezone: true,
  emailVerifiedAt: true,
  deletedAt: true,
  createdAt: true,
} as const;

function nullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export const privacyServiceRepository: PrivacyServiceRepository = {
  findUser(userId) {
    return prisma.user.findUnique({ where: { id: userId }, select: userSelect });
  },

  findUserByEmail(email) {
    return prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: userSelect,
    });
  },

  async hasEnabledTotp(userId) {
    const totp = await prisma.userTotp.findUnique({
      where: { userId },
      select: { enabledAt: true },
    });

    return totp?.enabledAt !== null && totp?.enabledAt !== undefined;
  },

  async findTotpSecret(userId) {
    const totp = await prisma.userTotp.findUnique({
      where: { userId },
      select: { enabledAt: true, secretEncrypted: true },
    });

    return totp?.enabledAt ? totp.secretEncrypted : null;
  },

  createExport(tenant, userId) {
    return prisma.dataExport.create({
      data: { ...tenantWhere(tenant), userId },
      select: exportSelect,
    });
  },

  listExports(tenant, userId) {
    return prisma.dataExport.findMany({
      where: { ...tenantWhere(tenant), userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: exportSelect,
    });
  },

  findExport(tenant, userId, exportId) {
    return prisma.dataExport.findFirst({
      where: { id: exportId, ...tenantWhere(tenant), userId },
      select: exportSelect,
    });
  },

  findExportById(exportId) {
    return prisma.dataExport.findUnique({ where: { id: exportId }, select: exportSelect });
  },

  async markExportProcessing(exportId) {
    await prisma.dataExport.updateMany({
      where: { id: exportId, status: { in: ["queued", "processing"] } },
      data: { status: "processing", error: null },
    });
  },

  markExportReady(exportId, storageKey, expiresAt) {
    return prisma.dataExport.update({
      where: { id: exportId },
      data: { status: "ready", storageKey, expiresAt, error: null },
      select: exportSelect,
    });
  },

  async markExportFailed(exportId, error) {
    await prisma.dataExport.updateMany({
      where: { id: exportId, status: { not: "ready" } },
      data: { status: "failed", error },
    });
  },

  async collectPersonalData(userId) {
    const [
      user,
      memberships,
      preferences,
      projects,
      cards,
      assignments,
      comments,
      activities,
      notifications,
      attachments,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          locale: true,
          timezone: true,
          emailVerifiedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.membership.findMany({
        where: { userId },
        select: {
          organization: { select: { id: true, name: true, slug: true } },
          role: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.userPreference.findUnique({
        where: { userId },
        select: { theme: true, locale: true, createdAt: true, updatedAt: true },
      }),
      prisma.project.findMany({
        where: { createdById: userId },
        select: { id: true, name: true, key: true, createdAt: true },
      }),
      prisma.card.findMany({
        where: { createdById: userId, deletedAt: null },
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          dueDate: true,
          completedAt: true,
          createdAt: true,
          board: { select: { name: true } },
        },
        take: 5_000,
      }),
      prisma.cardAssignee.findMany({
        where: { userId },
        select: {
          createdAt: true,
          card: { select: { id: true, title: true, board: { select: { name: true } } } },
        },
        take: 5_000,
      }),
      prisma.comment.findMany({
        where: { authorId: userId, deletedAt: null },
        select: { id: true, body: true, cardId: true, createdAt: true },
        take: 5_000,
      }),
      prisma.activity.findMany({
        where: { actorId: userId },
        select: { verb: true, entityType: true, entityId: true, createdAt: true },
        take: 5_000,
      }),
      prisma.notification.findMany({
        where: { userId },
        select: { type: true, title: true, body: true, createdAt: true, readAt: true },
        take: 5_000,
      }),
      prisma.attachment.findMany({
        where: { uploaderId: userId },
        select: { fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
        take: 5_000,
      }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      profile: user ?? {},
      memberships: memberships.map((membership) => ({
        organization: membership.organization,
        role: membership.role,
        status: membership.status,
        joinedAt: membership.createdAt,
      })),
      preferences,
      projectsCreated: projects,
      cardsCreated: cards,
      cardAssignments: assignments,
      comments,
      activities,
      notifications,
      attachments,
    };
  },

  findPendingDeletion(userId) {
    return prisma.accountDeletion.findFirst({
      where: { userId, status: "pending" },
      orderBy: { createdAt: "desc" },
      select: deletionSelect,
    });
  },

  findLatestDeletion(userId) {
    return prisma.accountDeletion.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: deletionSelect,
    });
  },

  createDeletion(input) {
    return prisma.accountDeletion.create({
      data: {
        ...tenantWhere(input.tenant),
        userId: input.userId,
        scheduledFor: input.scheduledFor,
        reason: input.reason,
      },
      select: deletionSelect,
    });
  },

  async cancelDeletion(tenant, userId) {
    const pending = await prisma.accountDeletion.findFirst({
      where: { ...tenantWhere(tenant), userId, status: "pending" },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (!pending) {
      return null;
    }

    return prisma.accountDeletion.update({
      where: { id: pending.id },
      data: { status: "cancelled" },
      select: deletionSelect,
    });
  },

  async countActiveOwners(organizationId) {
    return prisma.membership.count({
      where: { organizationId, role: "owner", status: "active" },
    });
  },

  listActiveMemberships(userId) {
    return prisma.membership.findMany({
      where: { userId, status: "active", organization: { deletedAt: null } },
      select: { organizationId: true, role: true },
    });
  },

  async markUserDeleted(userId, deletedAt) {
    await prisma.user.update({ where: { id: userId }, data: { deletedAt } });
  },

  async restoreUser(userId) {
    await prisma.user.update({ where: { id: userId }, data: { deletedAt: null } });
  },

  async revokeSessions(userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async anonymizeUser(userId, now) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          email: `deleted-${userId}@anonymized.invalid`,
          name: null,
          passwordHash: null,
          emailVerifiedAt: null,
          deletedAt: now,
        },
      });
      await tx.account.deleteMany({ where: { userId } });
      await tx.refreshToken.deleteMany({ where: { userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.twoFactorChallenge.deleteMany({ where: { userId } });
      await tx.userTotp.deleteMany({ where: { userId } });
      await tx.notificationPreference.deleteMany({ where: { userId } });
      await tx.dataExport.deleteMany({ where: { userId } });
    });
  },

  async completeDeletion(tenant, deletionId, now) {
    await prisma.accountDeletion.updateMany({
      where: { id: deletionId, ...tenantWhere(tenant), status: "pending" },
      data: { status: "completed", completedAt: now },
    });
  },

  listDueDeletions(now) {
    return prisma.accountDeletion.findMany({
      where: { status: "pending", scheduledFor: { lte: now } },
      select: deletionSelect,
    });
  },

  async getRetention(tenant) {
    return prisma.organizationRetention.upsert({
      where: { organizationId: tenant.organizationId },
      create: { organizationId: tenant.organizationId },
      update: {},
      select: retentionSelect,
    });
  },

  updateRetention(tenant, input) {
    return prisma.organizationRetention.upsert({
      where: { organizationId: tenant.organizationId },
      create: {
        organizationId: tenant.organizationId,
        ...input,
      },
      update: input,
      select: retentionSelect,
    });
  },

  listRetention() {
    return prisma.organizationRetention.findMany({ select: retentionSelect });
  },

  listOrganizationIds() {
    return prisma.organization
      .findMany({
        where: { deletedAt: null },
        select: { id: true },
      })
      .then((organizations) => organizations.map((organization) => organization.id));
  },

  async cleanup(tenant, input) {
    const expired = await prisma.dataExport.findMany({
      where: {
        ...tenantWhere(tenant),
        OR: [
          { expiresAt: { lte: input.now } },
          { createdAt: { lt: input.exportCutoff } },
          { status: "failed" },
        ],
      },
      select: { id: true, storageKey: true },
      take: 5_000,
    });
    const [activities, notifications, automationRuns] = await Promise.all([
      prisma.activity.deleteMany({
        where: { ...tenantWhere(tenant), createdAt: { lt: input.activityCutoff } },
      }),
      prisma.notification.deleteMany({
        where: { ...tenantWhere(tenant), createdAt: { lt: input.notificationCutoff } },
      }),
      prisma.automationRun.deleteMany({
        where: { ...tenantWhere(tenant), createdAt: { lt: input.activityCutoff } },
      }),
    ]);
    const exports = await prisma.dataExport.deleteMany({
      where: { id: { in: expired.map((entry) => entry.id) }, ...tenantWhere(tenant) },
    });

    return {
      activitiesDeleted: activities.count,
      notificationsDeleted: notifications.count,
      exportsDeleted: exports.count,
      automationRunsDeleted: automationRuns.count,
      storageKeys: expired
        .map((entry) => nullableString(entry.storageKey))
        .filter((key): key is string => key !== null),
    };
  },
};
