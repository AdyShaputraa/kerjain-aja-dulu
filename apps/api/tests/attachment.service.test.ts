import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createAttachmentService } from "../src/modules/attachments/attachment.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { ObjectStorage } from "../src/lib/storage";
import type {
  AttachmentCardRecord,
  AttachmentRecord,
  AttachmentServiceRepository,
  AttachmentWithContextRecord,
} from "../src/modules/attachments/attachment.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const attachmentId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const actorId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const uploaderId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member", userId = actorId): AuthContext {
  return {
    userId,
    membershipId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function card(overrides: Partial<AttachmentCardRecord> = {}): AttachmentCardRecord {
  return { id: cardId, boardId, projectId, listArchivedAt: null, ...overrides };
}

function attachment(overrides: Partial<AttachmentRecord> = {}): AttachmentRecord {
  return {
    id: attachmentId,
    cardId,
    uploaderId,
    fileName: "report.pdf",
    mimeType: "application/pdf",
    sizeBytes: 1024,
    storageKey: "organizations/org/cards/card/file-report.pdf",
    status: "pending",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    uploader: { id: uploaderId, name: "Uploader", email: "uploader@example.com" },
    ...overrides,
  };
}

function attachmentWithContext(
  overrides: Partial<AttachmentWithContextRecord> = {},
): AttachmentWithContextRecord {
  return { ...attachment(), boardId, projectId, listArchivedAt: null, ...overrides };
}

function createRepository(
  overrides: Partial<AttachmentServiceRepository> = {},
): AttachmentServiceRepository {
  return {
    findCard: vi.fn(async () => card()),
    listReady: vi.fn(async () => [attachment({ status: "ready" })]),
    findById: vi.fn(async () => attachmentWithContext()),
    findPendingForUploader: vi.fn(async () => attachment()),
    createPending: vi.fn(async (_tenant, _cardId, _uploaderId, input) => ({
      ...attachment(),
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageKey: input.storageKey,
    })),
    markReady: vi.fn(async () => attachment({ status: "ready" })),
    remove: vi.fn(async () => true),
    ...overrides,
  };
}

function createStorage(overrides: Partial<ObjectStorage> = {}): ObjectStorage {
  return {
    presignUpload: vi.fn(async () => ({
      url: "https://storage.test/upload",
      headers: { "Content-Type": "application/pdf" },
      expiresAt: new Date("2026-01-01T00:10:00Z"),
    })),
    presignDownload: vi.fn(async () => ({
      url: "https://storage.test/download",
      expiresAt: new Date("2026-01-01T00:10:00Z"),
    })),
    headObject: vi.fn(async () => ({ contentLength: 1024, contentType: "application/pdf" })),
    putObject: vi.fn(async () => undefined),
    deleteObject: vi.fn(async () => undefined),
    ...overrides,
  };
}

function createAuthorizer(): ProjectAuthorizer {
  return {
    resolve: vi.fn(async (actor, id) => ({
      projectId: id,
      effective: { role: actor.role, source: "organization" as const },
    })),
    authorize: vi.fn(async (actor, id, action: RbacAction) => {
      if (!can(actor.role, action)) {
        throw new AppError(403, "Forbidden", "No permission.", { code: "FORBIDDEN" });
      }

      return { projectId: id, effective: { role: actor.role, source: "organization" as const } };
    }),
  };
}

function createEvents(): DomainEventPublisher {
  return { publish: vi.fn() };
}

function createService(
  repository: AttachmentServiceRepository = createRepository(),
  storage: ObjectStorage = createStorage(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return createAttachmentService({ repository, storage, authorizer, events });
}

const validInput = {
  fileName: "report.pdf",
  mimeType: "application/pdf" as const,
  sizeBytes: 1024,
};

describe("attachment service", () => {
  it("presigns a valid upload with a server-side storage key", async () => {
    const repository = createRepository();
    const storage = createStorage();
    const service = createService(repository, storage);

    const result = await service.presign(context(), cardId, validInput);

    expect(repository.createPending).toHaveBeenCalledWith(
      tenant,
      cardId,
      actorId,
      expect.objectContaining({
        fileName: "report.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        storageKey: expect.stringMatching(
          new RegExp(
            `^organizations/${tenant.organizationId}/cards/${cardId}/[0-9a-f-]+-report\\.pdf$`,
          ),
        ),
      }),
    );
    expect(storage.presignUpload).toHaveBeenCalledWith({
      key: expect.stringContaining(`cards/${cardId}/`),
      contentType: "application/pdf",
      sizeBytes: 1024,
      expiresInSeconds: 600,
    });
    expect(result.uploadUrl).toBe("https://storage.test/upload");
  });

  it("rejects disallowed file types and oversized files", async () => {
    const service = createService();

    await expect(
      service.presign(context(), cardId, {
        fileName: "evil.svg",
        mimeType: "image/svg+xml" as never,
        sizeBytes: 10,
      }),
    ).rejects.toMatchObject({ status: 400, code: "ATTACHMENT_TYPE_NOT_ALLOWED" });

    await expect(
      service.presign(context(), cardId, {
        ...validInput,
        sizeBytes: 26 * 1024 * 1024,
      }),
    ).rejects.toMatchObject({ status: 400, code: "ATTACHMENT_TOO_LARGE" });
  });

  it("reuses a pending attachment when a retry is requested", async () => {
    const repository = createRepository();
    const service = createService(repository);

    await service.presign(context(), cardId, { ...validInput, attachmentId });

    expect(repository.findPendingForUploader).toHaveBeenCalledWith(
      tenant,
      attachmentId,
      cardId,
      actorId,
    );
    expect(repository.createPending).not.toHaveBeenCalled();
  });

  it("rejects a retry that changes the file metadata", async () => {
    const service = createService();

    await expect(
      service.presign(context(), cardId, {
        ...validInput,
        fileName: "other.pdf",
        attachmentId,
      }),
    ).rejects.toMatchObject({ status: 400, code: "ATTACHMENT_RETRY_MISMATCH" });
  });

  it("blocks viewers from uploading", async () => {
    const service = createService();

    await expect(service.presign(context("viewer"), cardId, validInput)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("completes an upload after verifying the stored object", async () => {
    const repository = createRepository();
    const storage = createStorage();
    const events = createEvents();
    const service = createService(repository, storage, createAuthorizer(), events);

    const result = await service.complete(context("member", uploaderId), cardId, {
      attachmentId,
    });

    expect(storage.headObject).toHaveBeenCalledWith(expect.stringContaining("cards/"));
    expect(repository.markReady).toHaveBeenCalledWith(tenant, attachmentId);
    expect(result.status).toBe("ready");
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "attachment.uploaded" }),
    );
  });

  it("rejects completion when the object is missing or has the wrong size", async () => {
    const missing = createService(
      createRepository(),
      createStorage({ headObject: vi.fn(async () => null) }),
    );

    await expect(
      missing.complete(context("member", uploaderId), cardId, { attachmentId }),
    ).rejects.toMatchObject({ status: 400, code: "ATTACHMENT_UPLOAD_MISSING" });

    const wrongSize = createService(
      createRepository(),
      createStorage({
        headObject: vi.fn(async () => ({ contentLength: 5, contentType: "application/pdf" })),
      }),
    );

    await expect(
      wrongSize.complete(context("member", uploaderId), cardId, { attachmentId }),
    ).rejects.toMatchObject({ status: 400, code: "ATTACHMENT_SIZE_MISMATCH" });
  });

  it("only allows the uploader, an admin, or the owner to complete an upload", async () => {
    const service = createService(createRepository(), createStorage());

    await expect(
      service.complete(context("member", actorId), cardId, { attachmentId }),
    ).rejects.toMatchObject({ status: 403, code: "ATTACHMENT_FORBIDDEN" });

    await expect(
      service.complete(context("admin", actorId), cardId, { attachmentId }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("downloads only ready attachments", async () => {
    const pending = createService(
      createRepository({
        findById: vi.fn(async () => attachmentWithContext({ status: "pending" })),
      }),
    );

    await expect(pending.download(context("viewer"), attachmentId)).rejects.toMatchObject({
      status: 404,
    });

    const ready = createService(
      createRepository({
        findById: vi.fn(async () => attachmentWithContext({ status: "ready" })),
      }),
    );

    await expect(ready.download(context("viewer"), attachmentId)).resolves.toMatchObject({
      url: "https://storage.test/download",
    });
  });

  it("deletes the storage object and metadata for the uploader", async () => {
    const repository = createRepository();
    const storage = createStorage();
    const events = createEvents();
    const service = createService(repository, storage, createAuthorizer(), events);

    await service.remove(context("member", uploaderId), attachmentId);

    expect(storage.deleteObject).toHaveBeenCalledWith(expect.stringContaining("cards/"));
    expect(repository.remove).toHaveBeenCalledWith(tenant, attachmentId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "attachment.deleted" }),
    );
  });

  it("blocks a non-uploader member from deleting an attachment", async () => {
    const service = createService();

    await expect(service.remove(context("member", actorId), attachmentId)).rejects.toMatchObject({
      status: 403,
      code: "ATTACHMENT_FORBIDDEN",
    });
  });

  it("hides attachments on archived cards", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => card({ listArchivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.list(context("viewer"), cardId)).rejects.toMatchObject({ status: 404 });
  });
});
