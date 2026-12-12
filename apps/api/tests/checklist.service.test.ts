import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { InvalidMoveBoundsError } from "../src/lib/move-bounds";
import { createChecklistService } from "../src/modules/checklists/checklist.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type {
  ChecklistCardRecord,
  ChecklistItemRecord,
  ChecklistItemWithCardRecord,
  ChecklistServiceRepository,
} from "../src/modules/checklists/checklist.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const itemId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function item(overrides: Partial<ChecklistItemRecord> = {}): ChecklistItemRecord {
  return {
    id: itemId,
    cardId,
    content: "Write tests",
    position: "i",
    completedAt: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function card(overrides: Partial<ChecklistCardRecord> = {}): ChecklistCardRecord {
  return { id: cardId, projectId, listArchivedAt: null, ...overrides };
}

function itemWithCard(overrides: Partial<ChecklistItemWithCardRecord> = {}) {
  return { ...item(), projectId, listArchivedAt: null, ...overrides };
}

function createRepository(
  overrides: Partial<ChecklistServiceRepository> = {},
): ChecklistServiceRepository {
  return {
    findCard: vi.fn(async () => card()),
    list: vi.fn(async () => [item()]),
    findItem: vi.fn(async () => itemWithCard()),
    create: vi.fn(async () => item()),
    update: vi.fn(async () => item()),
    remove: vi.fn(async () => true),
    move: vi.fn(async () => item()),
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

function createService(
  repository: ChecklistServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
) {
  return createChecklistService({ repository, authorizer });
}

describe("checklist service", () => {
  it("lists items after read authorization", async () => {
    const authorizer = createAuthorizer();
    const service = createService(createRepository(), authorizer);

    await expect(service.list(context("viewer"), cardId)).resolves.toHaveLength(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("blocks viewers from adding items", async () => {
    const service = createService();

    await expect(
      service.create(context("viewer"), cardId, { content: "Item" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("adds an item", async () => {
    const repository = createRepository();
    const service = createService(repository);

    await service.create(context(), cardId, { content: "Item" });

    expect(repository.create).toHaveBeenCalledWith(tenant, cardId, "Item");
  });

  it("sets completedAt when an item is completed", async () => {
    const now = new Date("2026-03-01T10:00:00Z");
    const repository = createRepository({
      update: vi.fn(async (_tenant, _id, input) =>
        item({ completedAt: input.completedAt ?? null }),
      ),
    });
    const service = createChecklistService({
      repository,
      authorizer: createAuthorizer(),
      now: () => now,
    });

    await service.update(context(), itemId, { completed: true });

    expect(repository.update).toHaveBeenCalledWith(tenant, itemId, { completedAt: now });
  });

  it("clears completedAt when an item is reopened", async () => {
    const repository = createRepository();
    const service = createService(repository);

    await service.update(context(), itemId, { completed: false });

    expect(repository.update).toHaveBeenCalledWith(tenant, itemId, { completedAt: null });
  });

  it("maps invalid move bounds to a validation error", async () => {
    const repository = createRepository({
      move: vi.fn(async () => {
        throw new InvalidMoveBoundsError("anchor_not_found");
      }),
    });
    const service = createService(repository);

    await expect(service.move(context(), itemId, { beforeId: cardId })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_MOVE_BOUNDS",
    });
  });

  it("maps position exhaustion to a conflict", async () => {
    const repository = createRepository({
      move: vi.fn(async () => {
        throw Object.assign(new Error("full"), { name: "PositionExhaustedError" });
      }),
    });
    const service = createService(repository);

    await expect(service.move(context(), itemId, {})).rejects.toMatchObject({
      status: 409,
      code: "POSITION_CONFLICT",
    });
  });

  it("hides items on archived lists", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => card({ listArchivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.list(context(), cardId)).rejects.toMatchObject({ status: 404 });
  });

  it("returns 404 when the item disappears", async () => {
    const repository = createRepository({ remove: vi.fn(async () => false) });
    const service = createService(repository);

    await expect(service.remove(context(), itemId)).rejects.toMatchObject({ status: 404 });
  });
});
