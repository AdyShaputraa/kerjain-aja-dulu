import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createLabelService } from "../src/modules/labels/label.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  LabelCardRecord,
  LabelServiceRepository,
  LabelWithProjectRecord,
} from "../src/modules/labels/label.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const labelId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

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

function label(overrides: Partial<LabelWithProjectRecord> = {}): LabelWithProjectRecord {
  return {
    id: labelId,
    boardId,
    name: "Bug",
    color: "red",
    projectId,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function card(overrides: Partial<LabelCardRecord> = {}): LabelCardRecord {
  return { id: cardId, boardId, projectId, listArchivedAt: null, ...overrides };
}

function createRepository(overrides: Partial<LabelServiceRepository> = {}): LabelServiceRepository {
  return {
    findBoard: vi.fn(async () => ({ id: boardId, projectId })),
    list: vi.fn(async () => [label()]),
    findById: vi.fn(async () => label()),
    create: vi.fn(async () => label()),
    update: vi.fn(async () => label()),
    remove: vi.fn(async () => true),
    findCard: vi.fn(async () => card()),
    assign: vi.fn(async () => undefined),
    unassign: vi.fn(async () => undefined),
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
  repository: LabelServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return createLabelService({ repository, authorizer, events });
}

describe("label service", () => {
  it("lists labels after read authorization", async () => {
    const authorizer = createAuthorizer();
    const service = createService(createRepository(), authorizer);

    await expect(service.list(context("viewer"), boardId)).resolves.toHaveLength(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("blocks viewers from creating labels", async () => {
    const service = createService();

    await expect(
      service.create(context("viewer"), boardId, { name: "Bug", color: "red" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("creates a label and publishes label.created", async () => {
    const events = createEvents();
    const repository = createRepository();
    const service = createService(repository, createAuthorizer(), events);

    await service.create(context(), boardId, { name: "Bug", color: "red" });

    expect(repository.create).toHaveBeenCalledWith(tenant, boardId, {
      name: "Bug",
      color: "red",
    });
    expect(events.publish).toHaveBeenCalledWith(expect.objectContaining({ name: "label.created" }));
  });

  it("maps duplicate label names to a conflict", async () => {
    const repository = createRepository({
      create: vi.fn(async () => {
        throw Object.assign(new Error("duplicate"), { code: "P2002" });
      }),
    });
    const service = createService(repository);

    await expect(
      service.create(context(), boardId, { name: "Bug", color: "red" }),
    ).rejects.toMatchObject({ status: 409, code: "LABEL_NAME_TAKEN" });
  });

  it("rejects assigning a label from another board", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => label({ boardId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" })),
    });
    const service = createService(repository);

    await expect(service.addToCard(context(), cardId, labelId)).rejects.toMatchObject({
      status: 400,
      code: "LABEL_BOARD_MISMATCH",
    });
    expect(repository.assign).not.toHaveBeenCalled();
  });

  it("assigns a label and publishes card.label_added", async () => {
    const events = createEvents();
    const repository = createRepository();
    const service = createService(repository, createAuthorizer(), events);

    await service.addToCard(context(), cardId, labelId);

    expect(repository.assign).toHaveBeenCalledWith(tenant, cardId, labelId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "card.label_added",
        payload: expect.objectContaining({ labelId }),
      }),
    );
  });

  it("hides labels on archived cards", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => card({ listArchivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.addToCard(context(), cardId, labelId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("publishes label.deleted when a label is removed", async () => {
    const events = createEvents();
    const service = createService(createRepository(), createAuthorizer(), events);

    await service.remove(context(), labelId);

    expect(events.publish).toHaveBeenCalledWith(expect.objectContaining({ name: "label.deleted" }));
  });

  it("returns 404 when the label is missing", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createService(repository);

    await expect(service.update(context(), labelId, { name: "New" })).rejects.toMatchObject({
      status: 404,
    });
  });
});
