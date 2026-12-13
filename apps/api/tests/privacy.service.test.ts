import { describe, expect, it, vi } from "vitest";

import { createSecretBox } from "../src/lib/secret-box";
import { totpCode } from "../src/lib/totp";
import { hashPassword } from "../src/modules/auth/password.service";
import { createPrivacyService } from "../src/modules/privacy/privacy.service";
import { createRbacPolicy } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { ObjectStorage } from "../src/lib/storage";
import type {
  AccountDeletionRecord,
  DataExportRecord,
  PrivacyServiceRepository,
  RetentionRecord,
} from "../src/modules/privacy/privacy.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const userId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const exportId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const deletionId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-01-01T00:00:00.000Z");
const box = createSecretBox("privacy-test-key");

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId,
    membershipId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function dataExport(overrides: Partial<DataExportRecord> = {}): DataExportRecord {
  return {
    id: exportId,
    organizationId: tenant.organizationId,
    userId,
    status: "queued",
    storageKey: null,
    error: null,
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function deletion(overrides: Partial<AccountDeletionRecord> = {}): AccountDeletionRecord {
  return {
    id: deletionId,
    organizationId: tenant.organizationId,
    userId,
    requestedAt: now,
    scheduledFor: new Date("2026-01-31T00:00:00.000Z"),
    status: "pending",
    reason: null,
    completedAt: null,
    ...overrides,
  };
}

function retention(overrides: Partial<RetentionRecord> = {}): RetentionRecord {
  return {
    organizationId: tenant.organizationId,
    activityDays: 90,
    notificationDays: 30,
    exportHours: 24,
    updatedAt: now,
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<PrivacyServiceRepository> = {},
): PrivacyServiceRepository {
  return {
    findUser: vi.fn(async () => ({
      id: userId,
      email: "member@example.com",
      name: "Member",
      passwordHash: null,
      locale: "id",
      timezone: "UTC",
      emailVerifiedAt: now,
      deletedAt: null,
      createdAt: now,
    })),
    findUserByEmail: vi.fn(async () => null),
    hasEnabledTotp: vi.fn(async () => false),
    findTotpSecret: vi.fn(async () => null),
    createExport: vi.fn(async () => dataExport()),
    listExports: vi.fn(async () => []),
    findExport: vi.fn(async () => dataExport()),
    findExportById: vi.fn(async () => dataExport()),
    markExportProcessing: vi.fn(async () => undefined),
    markExportReady: vi.fn(async () => dataExport({ status: "ready", storageKey: "key" })),
    markExportFailed: vi.fn(async () => undefined),
    collectPersonalData: vi.fn(async () => ({
      exportedAt: now.toISOString(),
      profile: { email: "member@example.com" },
      memberships: [],
      preferences: null,
      projectsCreated: [],
      cardsCreated: [],
      cardAssignments: [],
      comments: [],
      activities: [],
      notifications: [],
      attachments: [],
    })),
    findPendingDeletion: vi.fn(async () => null),
    findLatestDeletion: vi.fn(async () => null),
    createDeletion: vi.fn(async () => deletion()),
    cancelDeletion: vi.fn(async () => deletion({ status: "cancelled" })),
    countActiveOwners: vi.fn(async () => 2),
    listActiveMemberships: vi.fn(async () => [
      { organizationId: tenant.organizationId, role: "member" },
    ]),
    markUserDeleted: vi.fn(async () => undefined),
    restoreUser: vi.fn(async () => undefined),
    revokeSessions: vi.fn(async () => undefined),
    anonymizeUser: vi.fn(async () => undefined),
    completeDeletion: vi.fn(async () => undefined),
    listDueDeletions: vi.fn(async () => []),
    getRetention: vi.fn(async () => retention()),
    updateRetention: vi.fn(async (_tenant, input) => retention(input)),
    listRetention: vi.fn(async () => []),
    listOrganizationIds: vi.fn(async () => [tenant.organizationId]),
    cleanup: vi.fn(async () => ({
      activitiesDeleted: 2,
      notificationsDeleted: 1,
      exportsDeleted: 1,
      automationRunsDeleted: 1,
      storageKeys: ["key"],
    })),
    ...overrides,
  };
}

function createStorage(overrides: Partial<ObjectStorage> = {}): ObjectStorage {
  return {
    presignUpload: vi.fn(async () => ({
      url: "https://storage.test/upload",
      headers: {},
      expiresAt: now,
    })),
    presignDownload: vi.fn(async () => ({
      url: "https://storage.test/download",
      expiresAt: new Date(now.getTime() + 300_000),
    })),
    headObject: vi.fn(async () => null),
    putObject: vi.fn(async () => undefined),
    deleteObject: vi.fn(async () => undefined),
    ...overrides,
  };
}

function setup(
  overrides: Partial<PrivacyServiceRepository> = {},
  storage: ObjectStorage = createStorage(),
) {
  const repository = createRepository(overrides);
  const events: DomainEventPublisher = { publish: vi.fn() };
  const audit = { record: vi.fn(async () => undefined) };
  const queue = { enqueue: vi.fn(async () => true) };
  const logger = { info: vi.fn(), warn: vi.fn() };
  const service = createPrivacyService({
    repository,
    storage,
    policy: createRbacPolicy(),
    secretBox: box,
    queue,
    events,
    audit,
    logger,
    now: () => now,
  });

  return { service, repository, storage, events, audit, queue, logger };
}

describe("privacy service exports", () => {
  it("lists exports for every role", async () => {
    const { service, repository } = setup();

    await service.listExports(context("viewer"));

    expect(repository.listExports).toHaveBeenCalledWith(tenant, userId);
  });

  it("queues an export and rejects a second active export", async () => {
    const { service, repository, queue, events, audit } = setup();

    const record = await service.requestExport(context());

    expect(record.id).toBe(exportId);
    expect(queue.enqueue).toHaveBeenCalledWith(exportId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.export_requested" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "privacy.export_requested" }),
    );

    const active = setup({
      listExports: vi.fn(async () => [dataExport({ status: "processing" })]),
    });
    await expect(active.service.requestExport(context())).rejects.toMatchObject({
      status: 409,
      code: "EXPORT_IN_PROGRESS",
    });
    expect(repository.createExport).toHaveBeenCalled();
  });

  it("returns 404 for another user's export", async () => {
    const { service } = setup({ findExport: vi.fn(async () => null) });

    await expect(service.getExport(context(), exportId)).rejects.toMatchObject({ status: 404 });
  });

  it("creates a short-lived signed download only for a ready, unexpired export", async () => {
    const ready = setup({
      findExport: vi.fn(async () => dataExport({ status: "ready", storageKey: "key" })),
    });

    const download = await ready.service.downloadExport(context(), exportId);

    expect(download.url).toBe("https://storage.test/download");
    expect(ready.storage.presignDownload).toHaveBeenCalledWith(
      expect.objectContaining({ key: "key", contentType: "application/json" }),
    );

    const notReady = setup({ findExport: vi.fn(async () => dataExport({ status: "queued" })) });
    await expect(notReady.service.downloadExport(context(), exportId)).rejects.toMatchObject({
      status: 409,
      code: "EXPORT_NOT_READY",
    });

    const failed = setup({ findExport: vi.fn(async () => dataExport({ status: "failed" })) });
    await expect(failed.service.downloadExport(context(), exportId)).rejects.toMatchObject({
      status: 409,
      code: "EXPORT_FAILED",
    });

    const expired = setup({
      findExport: vi.fn(async () =>
        dataExport({
          status: "ready",
          storageKey: "key",
          expiresAt: new Date(now.getTime() - 1),
        }),
      ),
    });
    await expect(expired.service.downloadExport(context(), exportId)).rejects.toMatchObject({
      status: 410,
      code: "EXPORT_EXPIRED",
    });
  });

  it("processes an export into encrypted storage and marks it ready", async () => {
    const { service, repository, storage, events } = setup();

    await service.processExport(exportId);

    expect(repository.markExportProcessing).toHaveBeenCalledWith(exportId);
    expect(storage.putObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: expect.stringContaining(`privacy/exports/${userId}/${exportId}.json`),
        contentType: "application/json",
        encrypt: true,
      }),
    );
    expect(repository.markExportReady).toHaveBeenCalledWith(
      exportId,
      expect.any(String),
      new Date(now.getTime() + 24 * 60 * 60 * 1000),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.export_ready" }),
    );
  });

  it("marks failures without leaking the underlying error", async () => {
    const { service, repository, events, logger } = setup(
      {},
      createStorage({
        putObject: vi.fn(async () => {
          throw new Error("disk key leak");
        }),
      }),
    );

    await service.processExport(exportId);

    expect(repository.markExportFailed).toHaveBeenCalledWith(
      exportId,
      "The personal data export could not be completed.",
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.export_failed" }),
    );
    expect(JSON.stringify((logger.warn as ReturnType<typeof vi.fn>).mock.calls)).not.toContain(
      "disk key leak",
    );
  });

  it("skips missing or already ready exports", async () => {
    const missing = setup({ findExportById: vi.fn(async () => null) });
    await expect(missing.service.processExport(exportId)).resolves.toBeUndefined();
    expect(missing.repository.markExportProcessing).not.toHaveBeenCalled();

    const ready = setup({ findExportById: vi.fn(async () => dataExport({ status: "ready" })) });
    await expect(ready.service.processExport(exportId)).resolves.toBeUndefined();
    expect(ready.repository.markExportProcessing).not.toHaveBeenCalled();
  });
});

describe("privacy service account deletion", () => {
  it("requests deletion after password confirmation", async () => {
    const passwordHash = await hashPassword("correct horse battery staple");
    const { service, repository, events, audit } = setup({
      findUser: vi.fn(async () => ({
        id: userId,
        email: "member@example.com",
        name: "Member",
        passwordHash,
        locale: "id",
        timezone: "UTC",
        emailVerifiedAt: now,
        deletedAt: null,
        createdAt: now,
      })),
    });

    const record = await service.requestDeletion(context(), {
      password: "correct horse battery staple",
      reason: "no longer needed",
    });

    expect(record.id).toBe(deletionId);
    expect(repository.createDeletion).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant,
        userId,
        reason: "no longer needed",
        scheduledFor: new Date(now.getTime() + 30 * 86_400_000),
      }),
    );
    expect(repository.markUserDeleted).toHaveBeenCalledWith(userId, now);
    expect(repository.revokeSessions).toHaveBeenCalledWith(userId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.deletion_requested" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "privacy.deletion_requested" }),
    );
  });

  it("accepts a valid TOTP code as confirmation", async () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const { service } = setup({ findTotpSecret: vi.fn(async () => box.encrypt(secret)) });

    await expect(
      service.requestDeletion(context(), { code: totpCode(secret, now) }),
    ).resolves.toMatchObject({ id: deletionId });
  });

  it("rejects invalid confirmations, pending deletions, deleted users, and last owners", async () => {
    const invalid = setup();

    await expect(
      invalid.service.requestDeletion(context(), { password: "wrong" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_ACCOUNT_DELETION_CONFIRMATION" });

    const pending = setup({ findPendingDeletion: vi.fn(async () => deletion()) });
    await expect(
      pending.service.requestDeletion(context(), { password: "x" }),
    ).rejects.toMatchObject({ status: 409, code: "ACCOUNT_DELETION_PENDING" });

    const deleted = setup({
      findUser: vi.fn(async () => ({
        id: userId,
        email: "member@example.com",
        name: null,
        passwordHash: null,
        locale: "id",
        timezone: "UTC",
        emailVerifiedAt: null,
        deletedAt: now,
        createdAt: now,
      })),
    });
    await expect(
      deleted.service.requestDeletion(context(), { password: "x" }),
    ).rejects.toMatchObject({ status: 409, code: "ACCOUNT_DELETION_PENDING" });

    const passwordHash = await hashPassword("correct horse battery staple");
    const lastOwner = setup({
      findUser: vi.fn(async () => ({
        id: userId,
        email: "owner@example.com",
        name: "Owner",
        passwordHash,
        locale: "id",
        timezone: "UTC",
        emailVerifiedAt: now,
        deletedAt: null,
        createdAt: now,
      })),
      listActiveMemberships: vi.fn(async () => [
        { organizationId: tenant.organizationId, role: "owner" },
      ]),
      countActiveOwners: vi.fn(async () => 1),
    });
    await expect(
      lastOwner.service.requestDeletion(context("owner"), {
        password: "correct horse battery staple",
      }),
    ).rejects.toMatchObject({ status: 409, code: "LAST_OWNER" });
  });

  it("cancels a pending deletion and restores the account", async () => {
    const { service, repository, events } = setup();

    await expect(service.cancelDeletion(context())).resolves.toMatchObject({
      status: "cancelled",
    });
    expect(repository.restoreUser).toHaveBeenCalledWith(userId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.deletion_cancelled" }),
    );

    const missing = setup({ cancelDeletion: vi.fn(async () => null) });
    await expect(missing.service.cancelDeletion(context())).rejects.toMatchObject({ status: 404 });
  });

  it("cancels a pending deletion for a deleted user with a valid access token", async () => {
    const { service, repository } = setup({
      findPendingDeletion: vi.fn(async () => deletion()),
    });

    await expect(service.cancelDeletionForUser(userId)).resolves.toMatchObject({
      status: "cancelled",
    });
    expect(repository.restoreUser).toHaveBeenCalledWith(userId);

    const missing = setup();
    await expect(missing.service.cancelDeletionForUser(userId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("cancels with credentials during the grace period", async () => {
    const passwordHash = await hashPassword("correct horse battery staple");
    const { service, repository } = setup({
      findUserByEmail: vi.fn(async () => ({
        id: userId,
        email: "member@example.com",
        name: null,
        passwordHash,
        locale: "id",
        timezone: "UTC",
        emailVerifiedAt: null,
        deletedAt: now,
        createdAt: now,
      })),
      findPendingDeletion: vi.fn(async () => deletion()),
    });

    await expect(
      service.cancelDeletionWithCredentials(
        { email: " member@example.com ", password: "correct horse battery staple" },
        { ip: "127.0.0.1" },
      ),
    ).resolves.toMatchObject({ status: "cancelled" });
    expect(repository.restoreUser).toHaveBeenCalledWith(userId);

    await expect(
      service.cancelDeletionWithCredentials({
        email: "member@example.com",
        password: "wrong",
      }),
    ).rejects.toMatchObject({ status: 401 });

    const notDeleted = setup({
      findUserByEmail: vi.fn(async () => ({
        id: userId,
        email: "member@example.com",
        name: "Member",
        passwordHash,
        locale: "id",
        timezone: "UTC",
        emailVerifiedAt: now,
        deletedAt: null,
        createdAt: now,
      })),
    });
    await expect(
      notDeleted.service.cancelDeletionWithCredentials({
        email: "member@example.com",
        password: "correct horse battery staple",
      }),
    ).rejects.toMatchObject({ status: 401 });

    const noPending = setup({
      findUserByEmail: vi.fn(async () => ({
        id: userId,
        email: "member@example.com",
        name: null,
        passwordHash,
        locale: "id",
        timezone: "UTC",
        emailVerifiedAt: null,
        deletedAt: now,
        createdAt: now,
      })),
    });
    await expect(
      noPending.service.cancelDeletionWithCredentials({
        email: "member@example.com",
        password: "correct horse battery staple",
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("processes due deletions and anonymizes accounts", async () => {
    const { service, repository, events, logger } = setup({
      listDueDeletions: vi.fn(async () => [deletion()]),
    });

    await expect(service.processDueDeletions()).resolves.toBe(1);
    expect(repository.anonymizeUser).toHaveBeenCalledWith(userId, now);
    expect(repository.completeDeletion).toHaveBeenCalledWith(tenant, deletionId, now);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.account_deleted" }),
    );

    const failing = setup({
      listDueDeletions: vi.fn(async () => [deletion()]),
      anonymizeUser: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    await expect(failing.service.processDueDeletions()).resolves.toBe(0);
    expect((failing.logger.warn as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);
    expect(logger).toBeDefined();
  });
});

describe("privacy service retention and cleanup", () => {
  it("reads retention only for owners and admins", async () => {
    const { service } = setup();

    await expect(service.getRetention(context("admin"))).resolves.toMatchObject({
      activityDays: 90,
    });
    await expect(service.getRetention(context("member"))).rejects.toMatchObject({ status: 403 });
  });

  it("updates retention only for owners", async () => {
    const { service, repository, events, audit } = setup();

    await expect(
      service.updateRetention(context("admin"), { activityDays: 30 }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      service.updateRetention(context("owner"), { activityDays: 30 }),
    ).resolves.toMatchObject({ activityDays: 30 });
    expect(repository.updateRetention).toHaveBeenCalledWith(tenant, { activityDays: 30 });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.retention_updated" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "privacy.retention_updated" }),
    );
  });

  it("runs cleanup with defaults for organizations without settings", async () => {
    const { service, repository, storage, events } = setup({
      listRetention: vi.fn(async () => [retention({ activityDays: 7, notificationDays: 7 })]),
      listOrganizationIds: vi.fn(async () => [
        tenant.organizationId,
        "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
      ]),
    });

    const result = await service.cleanup();

    expect(result).toEqual({
      organizations: 2,
      activitiesDeleted: 4,
      notificationsDeleted: 2,
      exportsDeleted: 2,
      automationRunsDeleted: 2,
      filesDeleted: 2,
    });
    expect(repository.cleanup).toHaveBeenCalledTimes(2);
    expect(repository.cleanup).toHaveBeenCalledWith(
      tenant,
      expect.objectContaining({
        activityCutoff: new Date(now.getTime() - 7 * 86_400_000),
      }),
    );
    expect(storage.deleteObject).toHaveBeenCalledWith("key");
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "privacy.cleanup_completed" }),
    );
  });

  it("returns personal data for the export worker", async () => {
    const { service, repository } = setup();

    await service.personalData(userId);

    expect(repository.collectPersonalData).toHaveBeenCalledWith(userId);
  });
});
