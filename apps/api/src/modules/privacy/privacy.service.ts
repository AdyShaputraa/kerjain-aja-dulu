import { AppError } from "../../lib/app-error.js";
import { ACCOUNT_DELETION_GRACE_DAYS, DATA_EXPORT_TTL_HOURS } from "../../lib/contracts/privacy.js";
import { verifyPassword } from "../../lib/password.js";
import { verifyTotp } from "../../lib/totp.js";

import type {
  AccountDeletionCancelRequest,
  AccountDeletionRequest,
  UpdateRetentionRequest,
} from "../../lib/contracts/privacy.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { SecretBox } from "../../lib/secret-box.js";
import type { ObjectStorage } from "../../lib/storage.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { RbacPolicy } from "../rbac/rbac.policy.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  AccountDeletionRecord,
  DataExportRecord,
  PersonalDataRecord,
  PrivacyServiceRepository,
  RetentionRecord,
} from "./privacy.repository.js";
import type { Logger } from "pino";

export interface PrivacyExportQueue {
  enqueue(jobId: string): Promise<boolean>;
}

export interface ExportDownload {
  url: string;
  expiresAt: string;
}

export interface CleanupResult {
  organizations: number;
  activitiesDeleted: number;
  notificationsDeleted: number;
  exportsDeleted: number;
  automationRunsDeleted: number;
  filesDeleted: number;
}

export interface PrivacyServiceDeps {
  repository: PrivacyServiceRepository;
  storage: ObjectStorage;
  policy: RbacPolicy;
  secretBox: SecretBox;
  queue?: PrivacyExportQueue;
  events?: DomainEventPublisher;
  audit?: AuditWriter;
  logger?: Pick<Logger, "info" | "warn">;
  now?: () => Date;
}

export interface PrivacyService {
  listExports(context: AuthContext): Promise<DataExportRecord[]>;
  requestExport(context: AuthContext): Promise<DataExportRecord>;
  getExport(context: AuthContext, exportId: string): Promise<DataExportRecord>;
  downloadExport(context: AuthContext, exportId: string): Promise<ExportDownload>;
  processExport(exportId: string): Promise<void>;
  getDeletion(context: AuthContext): Promise<AccountDeletionRecord | null>;
  requestDeletion(
    context: AuthContext,
    input: AccountDeletionRequest,
  ): Promise<AccountDeletionRecord>;
  cancelDeletion(context: AuthContext): Promise<AccountDeletionRecord>;
  cancelDeletionForUser(userId: string): Promise<AccountDeletionRecord>;
  cancelDeletionWithCredentials(
    input: AccountDeletionCancelRequest,
    meta?: { ip?: string; userAgent?: string },
  ): Promise<AccountDeletionRecord>;
  processDueDeletions(now?: Date): Promise<number>;
  getRetention(context: AuthContext): Promise<RetentionRecord>;
  updateRetention(context: AuthContext, input: UpdateRetentionRequest): Promise<RetentionRecord>;
  cleanup(now?: Date): Promise<CleanupResult>;
  personalData(userId: string): Promise<PersonalDataRecord>;
}

const DOWNLOAD_TTL_SECONDS = 5 * 60;
const DEFAULT_RETENTION = { activityDays: 365, notificationDays: 180, exportHours: 24 };

function tenantFor(organizationId: string): TenantContext {
  return Object.freeze({ organizationId });
}

function exportFileName(exportId: string): string {
  return `personal-data-${exportId}.json`;
}

export function createPrivacyService(deps: PrivacyServiceDeps): PrivacyService {
  const now = deps.now ?? (() => new Date());
  const logger = deps.logger;

  async function publish(
    name: DomainEventName,
    organizationId: string,
    actorId: string,
    entityId: string,
    extra: Record<string, string | number | boolean | null | string[]> = {},
  ): Promise<void> {
    deps.events?.publish({
      name,
      organizationId,
      actorId,
      occurredAt: now(),
      payload: {
        entityId,
        version: now().toISOString(),
        ...extra,
      },
      dedupeKey: `${name}:${entityId}:${now().toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  async function audit(
    context: { organizationId: string; userId: string | null },
    action: string,
    entityId: string | null,
    metadata: Record<string, unknown>,
    meta?: { ip?: string | undefined; userAgent?: string | undefined },
  ): Promise<void> {
    await deps.audit?.record({
      organizationId: context.organizationId,
      actorId: context.userId,
      action,
      entityType: "privacy",
      entityId,
      metadata,
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
    });
  }

  async function confirm(userId: string, input: AccountDeletionRequest): Promise<void> {
    const user = await deps.repository.findUser(userId);

    if (user === null) {
      throw new AppError(401, "Unauthorized", "Authentication is required.", {
        code: "UNAUTHENTICATED",
      });
    }

    if (input.code !== undefined) {
      const secret = await deps.repository.findTotpSecret(userId);

      if (secret !== null) {
        try {
          if (
            verifyTotp(deps.secretBox.decrypt(secret), input.code, {
              at: now(),
            })
          ) {
            return;
          }
        } catch {
          // Fall through to the generic confirmation error.
        }
      }
    }

    if (input.password !== undefined && user.passwordHash !== null) {
      if (await verifyPassword(user.passwordHash, input.password)) {
        return;
      }
    }

    throw new AppError(400, "Validation Error", "The confirmation is invalid.", {
      code: "INVALID_ACCOUNT_DELETION_CONFIRMATION",
      errors: [
        {
          path: input.code !== undefined ? "code" : "password",
          message: "Confirm with your password or a valid 2FA code.",
        },
      ],
    });
  }

  async function assertNotLastOwner(userId: string): Promise<void> {
    const memberships = await deps.repository.listActiveMemberships(userId);

    for (const membership of memberships) {
      if (membership.role !== "owner") {
        continue;
      }

      if ((await deps.repository.countActiveOwners(membership.organizationId)) <= 1) {
        throw new AppError(
          409,
          "Conflict",
          "Transfer organization ownership before deleting the last owner.",
          { code: "LAST_OWNER" },
        );
      }
    }
  }

  return {
    listExports(context) {
      deps.policy.requireOrgRole(context.role, ["owner", "admin", "member", "viewer"]);

      return deps.repository.listExports(context.tenant, context.userId);
    },

    async requestExport(context) {
      const active = (await deps.repository.listExports(context.tenant, context.userId)).find(
        (entry) => entry.status === "queued" || entry.status === "processing",
      );

      if (active) {
        throw new AppError(409, "Conflict", "A personal data export is already running.", {
          code: "EXPORT_IN_PROGRESS",
        });
      }

      const record = await deps.repository.createExport(context.tenant, context.userId);
      const enqueued = (await deps.queue?.enqueue(record.id)) ?? false;

      if (!enqueued) {
        logger?.warn(
          { event: "privacy.export_enqueue_failed", exportId: record.id },
          "Personal data export could not be enqueued",
        );
      }

      await publish("privacy.export_requested", context.organizationId, context.userId, record.id);
      await audit(context, "privacy.export_requested", record.id, { enqueued });

      return record;
    },

    async getExport(context, exportId) {
      const record = await deps.repository.findExport(context.tenant, context.userId, exportId);

      if (record === null) {
        throw new AppError(404, "Not Found", "The export was not found.", {
          code: "EXPORT_NOT_FOUND",
        });
      }

      return record;
    },

    async downloadExport(context, exportId) {
      const record = await this.getExport(context, exportId);

      if (record.status === "failed") {
        throw new AppError(409, "Conflict", "The export failed. Request a new one.", {
          code: "EXPORT_FAILED",
        });
      }

      if (record.status !== "ready" || record.storageKey === null) {
        throw new AppError(409, "Conflict", "The export is not ready yet.", {
          code: "EXPORT_NOT_READY",
        });
      }

      if (record.expiresAt !== null && record.expiresAt.getTime() <= now().getTime()) {
        throw new AppError(410, "Gone", "The export has expired. Request a new one.", {
          code: "EXPORT_EXPIRED",
        });
      }

      const download = await deps.storage.presignDownload({
        key: record.storageKey,
        fileName: exportFileName(record.id),
        contentType: "application/json",
        expiresInSeconds: DOWNLOAD_TTL_SECONDS,
      });

      return { url: download.url, expiresAt: download.expiresAt.toISOString() };
    },

    async processExport(exportId) {
      const record = await deps.repository.findExportById(exportId);

      if (record === null || record.status === "ready") {
        return;
      }

      await deps.repository.markExportProcessing(exportId);

      try {
        const data = await deps.repository.collectPersonalData(record.userId);
        const key = `organizations/${record.organizationId}/privacy/exports/${record.userId}/${exportId}.json`;

        await deps.storage.putObject({
          key,
          body: JSON.stringify(data, null, 2),
          contentType: "application/json",
          encrypt: true,
        });
        await deps.repository.markExportReady(
          exportId,
          key,
          new Date(now().getTime() + DATA_EXPORT_TTL_HOURS * 60 * 60 * 1000),
        );
        await publish("privacy.export_ready", record.organizationId, record.userId, exportId);
        logger?.info({ event: "privacy.export_ready", exportId }, "Personal data export is ready");
      } catch (error) {
        const message = "The personal data export could not be completed.";

        await deps.repository.markExportFailed(exportId, message);
        await publish("privacy.export_failed", record.organizationId, record.userId, exportId, {
          reason: message,
        });
        logger?.warn(
          {
            event: "privacy.export_failed",
            exportId,
            err: error instanceof Error ? error.name : "unknown",
          },
          "Personal data export failed",
        );
      }
    },

    getDeletion(context) {
      return deps.repository.findLatestDeletion(context.userId);
    },

    async requestDeletion(context, input) {
      const user = await deps.repository.findUser(context.userId);

      if (user === null || user.deletedAt !== null) {
        throw new AppError(409, "Conflict", "The account is already pending deletion.", {
          code: "ACCOUNT_DELETION_PENDING",
        });
      }

      if ((await deps.repository.findPendingDeletion(context.userId)) !== null) {
        throw new AppError(409, "Conflict", "The account is already pending deletion.", {
          code: "ACCOUNT_DELETION_PENDING",
        });
      }

      await confirm(context.userId, input);
      await assertNotLastOwner(context.userId);

      const scheduledFor = new Date(
        now().getTime() + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000,
      );
      const deletion = await deps.repository.createDeletion({
        tenant: context.tenant,
        userId: context.userId,
        scheduledFor,
        reason: input.reason ?? null,
      });

      await deps.repository.markUserDeleted(context.userId, now());
      await deps.repository.revokeSessions(context.userId);
      await publish(
        "privacy.deletion_requested",
        context.organizationId,
        context.userId,
        deletion.id,
      );
      await audit(context, "privacy.deletion_requested", deletion.id, {
        scheduledFor: scheduledFor.toISOString(),
      });

      return deletion;
    },

    async cancelDeletion(context) {
      const cancelled = await deps.repository.cancelDeletion(context.tenant, context.userId);

      if (cancelled === null) {
        throw new AppError(404, "Not Found", "No pending account deletion was found.", {
          code: "ACCOUNT_DELETION_NOT_FOUND",
        });
      }

      await deps.repository.restoreUser(context.userId);
      await publish(
        "privacy.deletion_cancelled",
        context.organizationId,
        context.userId,
        cancelled.id,
      );
      await audit(context, "privacy.deletion_cancelled", cancelled.id, {});

      return cancelled;
    },

    async cancelDeletionForUser(userId) {
      const pending = await deps.repository.findPendingDeletion(userId);

      if (pending === null) {
        throw new AppError(404, "Not Found", "No pending account deletion was found.", {
          code: "ACCOUNT_DELETION_NOT_FOUND",
        });
      }

      const tenant = tenantFor(pending.organizationId);
      const cancelled = await deps.repository.cancelDeletion(tenant, userId);

      if (cancelled === null) {
        throw new AppError(404, "Not Found", "No pending account deletion was found.", {
          code: "ACCOUNT_DELETION_NOT_FOUND",
        });
      }

      await deps.repository.restoreUser(userId);
      await publish("privacy.deletion_cancelled", pending.organizationId, userId, cancelled.id);
      await audit(
        { organizationId: pending.organizationId, userId },
        "privacy.deletion_cancelled",
        cancelled.id,
        {},
      );

      return cancelled;
    },

    async cancelDeletionWithCredentials(input, meta) {
      const user = await deps.repository.findUserByEmail(input.email.trim().toLowerCase());

      if (user === null || user.deletedAt === null) {
        throw new AppError(401, "Unauthorized", "The credentials are invalid.", {
          code: "INVALID_CREDENTIALS",
        });
      }

      const pending = await deps.repository.findPendingDeletion(user.id);

      if (pending === null) {
        throw new AppError(404, "Not Found", "No pending account deletion was found.", {
          code: "ACCOUNT_DELETION_NOT_FOUND",
        });
      }

      if (
        user.passwordHash === null ||
        !(await verifyPassword(user.passwordHash, input.password))
      ) {
        throw new AppError(401, "Unauthorized", "The credentials are invalid.", {
          code: "INVALID_CREDENTIALS",
        });
      }

      const cancelled = await deps.repository.cancelDeletion(
        tenantFor(pending.organizationId),
        user.id,
      );

      if (cancelled === null) {
        throw new AppError(404, "Not Found", "No pending account deletion was found.", {
          code: "ACCOUNT_DELETION_NOT_FOUND",
        });
      }

      await deps.repository.restoreUser(user.id);
      await publish("privacy.deletion_cancelled", pending.organizationId, user.id, cancelled.id);
      await audit(
        { organizationId: pending.organizationId, userId: user.id },
        "privacy.deletion_cancelled",
        cancelled.id,
        { method: "credentials" },
        meta,
      );

      return cancelled;
    },

    async processDueDeletions(at = now()) {
      const due = await deps.repository.listDueDeletions(at);
      let processed = 0;

      for (const deletion of due) {
        try {
          await deps.repository.anonymizeUser(deletion.userId, at);
          await deps.repository.completeDeletion(
            tenantFor(deletion.organizationId),
            deletion.id,
            at,
          );
          await publish(
            "privacy.account_deleted",
            deletion.organizationId,
            deletion.userId,
            deletion.id,
          );
          await audit(
            { organizationId: deletion.organizationId, userId: null },
            "privacy.account_deleted",
            deletion.id,
            {},
          );
          processed += 1;
        } catch (error) {
          logger?.warn(
            {
              event: "privacy.account_deletion_failed",
              deletionId: deletion.id,
              err: error instanceof Error ? error.name : "unknown",
            },
            "Account deletion failed",
          );
        }
      }

      return processed;
    },

    async getRetention(context) {
      deps.policy.requireOrgRole(context.role, ["owner", "admin"]);

      return deps.repository.getRetention(context.tenant);
    },

    async updateRetention(context, input) {
      deps.policy.requireOrgRole(context.role, ["owner"]);

      const retention = await deps.repository.updateRetention(context.tenant, input);

      await publish(
        "privacy.retention_updated",
        context.organizationId,
        context.userId,
        context.organizationId,
        {
          activityDays: retention.activityDays,
          notificationDays: retention.notificationDays,
          exportHours: retention.exportHours,
        },
      );
      await audit(context, "privacy.retention_updated", context.organizationId, { ...input });

      return retention;
    },

    async cleanup(at = now()) {
      const [configured, organizationIds] = await Promise.all([
        deps.repository.listRetention(),
        deps.repository.listOrganizationIds(),
      ]);
      const byOrganization = new Map(configured.map((entry) => [entry.organizationId, entry]));
      const result: CleanupResult = {
        organizations: 0,
        activitiesDeleted: 0,
        notificationsDeleted: 0,
        exportsDeleted: 0,
        automationRunsDeleted: 0,
        filesDeleted: 0,
      };

      for (const organizationId of organizationIds) {
        const retention = byOrganization.get(organizationId) ?? {
          ...DEFAULT_RETENTION,
          organizationId,
          updatedAt: at,
        };
        const counts = await deps.repository.cleanup(tenantFor(organizationId), {
          now: at,
          activityCutoff: new Date(at.getTime() - retention.activityDays * 86_400_000),
          notificationCutoff: new Date(at.getTime() - retention.notificationDays * 86_400_000),
          exportCutoff: new Date(at.getTime() - retention.exportHours * 60 * 60 * 1000),
        });
        const deleted = await Promise.allSettled(
          counts.storageKeys.map((key) => deps.storage.deleteObject(key)),
        );

        result.organizations += 1;
        result.activitiesDeleted += counts.activitiesDeleted;
        result.notificationsDeleted += counts.notificationsDeleted;
        result.exportsDeleted += counts.exportsDeleted;
        result.automationRunsDeleted += counts.automationRunsDeleted;
        result.filesDeleted += deleted.filter((entry) => entry.status === "fulfilled").length;

        if (
          counts.activitiesDeleted > 0 ||
          counts.notificationsDeleted > 0 ||
          counts.exportsDeleted > 0 ||
          counts.automationRunsDeleted > 0
        ) {
          await publish("privacy.cleanup_completed", organizationId, "system", organizationId, {
            activities: counts.activitiesDeleted,
            notifications: counts.notificationsDeleted,
            exports: counts.exportsDeleted,
            automationRuns: counts.automationRunsDeleted,
          });
          await audit(
            { organizationId, userId: null },
            "privacy.cleanup_completed",
            organizationId,
            { ...counts },
          );
        }
      }

      logger?.info(
        { event: "privacy.cleanup_completed", ...result },
        "Retention cleanup completed",
      );

      return result;
    },

    personalData(userId) {
      return deps.repository.collectPersonalData(userId);
    },
  };
}
