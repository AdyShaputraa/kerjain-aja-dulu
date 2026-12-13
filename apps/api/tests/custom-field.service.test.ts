import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createCustomFieldService } from "../src/modules/custom-fields/custom-field.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  CustomFieldCardRecord,
  CustomFieldRecord,
  CustomFieldServiceRepository,
  CustomFieldValueRecord,
} from "../src/modules/custom-fields/custom-field.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const otherProjectId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const fieldId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-12-13T08:00:00.000Z");

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function field(overrides: Partial<CustomFieldRecord> = {}): CustomFieldRecord {
  return {
    id: fieldId,
    projectId,
    name: "Priority",
    key: "priority",
    type: "select",
    options: ["Low", "High"],
    required: false,
    position: "a0",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function value(overrides: Partial<CustomFieldValueRecord> = {}): CustomFieldValueRecord {
  return {
    id: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    cardId,
    fieldId,
    valueText: null,
    valueNumber: null,
    valueDate: null,
    valueOption: "High",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function card(overrides: Partial<CustomFieldCardRecord> = {}): CustomFieldCardRecord {
  return {
    id: cardId,
    projectId,
    boardId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    listArchivedAt: null,
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<CustomFieldServiceRepository> = {},
): CustomFieldServiceRepository {
  return {
    findProject: vi.fn(async () => ({ id: projectId, archivedAt: null })),
    list: vi.fn(async () => [field()]),
    findById: vi.fn(async () => field()),
    findByKey: vi.fn(async () => null),
    create: vi.fn(async (_tenant, _projectId, input) => field(input)),
    update: vi.fn(async (_tenant, _fieldId, input) => ({ ...field(), ...input })),
    delete: vi.fn(async () => true),
    countValuesOutsideOptions: vi.fn(async () => 0),
    countValues: vi.fn(async () => 0),
    findCard: vi.fn(async () => card()),
    upsertValue: vi.fn(async (_tenant, _cardId, _fieldId, columns) => value({ ...columns })),
    deleteValue: vi.fn(async () => true),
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

function setup(repository: CustomFieldServiceRepository = createRepository()) {
  const events: DomainEventPublisher = { publish: vi.fn() };
  const authorizer = createAuthorizer();

  return {
    service: createCustomFieldService({ repository, authorizer, events, now: () => now }),
    repository,
    authorizer,
    events,
  };
}

describe("custom field service", () => {
  it("creates a select field with trimmed unique options and publishes an event", async () => {
    const { service, repository, events } = setup();

    const created = await service.create(context("admin"), projectId, {
      name: " Priority ",
      key: "Priority",
      type: "select",
      options: [" Low ", "High"],
      required: true,
    });

    expect(created.key).toBe("priority");
    expect(repository.create).toHaveBeenCalledWith(
      tenant,
      projectId,
      expect.objectContaining({
        name: "Priority",
        key: "priority",
        type: "select",
        options: ["Low", "High"],
        required: true,
      }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "custom_field.created" }),
    );
  });

  it("rejects invalid option configurations and duplicate keys", async () => {
    const { service } = setup();

    await expect(
      service.create(context("owner"), projectId, {
        name: "Priority",
        key: "priority",
        type: "select",
        options: [],
        required: false,
      }),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_OPTIONS_REQUIRED" });

    await expect(
      service.create(context("owner"), projectId, {
        name: "Priority",
        key: "priority",
        type: "select",
        options: ["Low", "low"],
        required: false,
      }),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_OPTION_DUPLICATE" });

    await expect(
      service.create(context("owner"), projectId, {
        name: "Priority",
        key: "priority",
        type: "text",
        options: ["Low"],
        required: false,
      }),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_OPTIONS_NOT_ALLOWED" });

    const duplicate = setup(
      createRepository({ findByKey: vi.fn(async () => field({ id: "other" })) }),
    );

    await expect(
      duplicate.service.create(context("owner"), projectId, {
        name: "Priority",
        key: "priority",
        type: "text",
        options: [],
        required: false,
      }),
    ).rejects.toMatchObject({ status: 409, code: "CUSTOM_FIELD_KEY_TAKEN" });
  });

  it("only lets owners and admins manage definitions", async () => {
    const { service } = setup();

    await expect(
      service.create(context("member"), projectId, {
        name: "Priority",
        key: "priority",
        type: "text",
        options: [],
        required: false,
      }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(service.list(context("viewer"), projectId)).resolves.toHaveLength(1);
  });

  it("locks the type while values exist and refuses to drop options in use", async () => {
    const locked = setup(createRepository({ countValues: vi.fn(async () => 2) }));

    await expect(
      locked.service.update(context("admin"), fieldId, { type: "text" }),
    ).rejects.toMatchObject({ status: 409, code: "CUSTOM_FIELD_TYPE_LOCKED" });

    const inUse = setup(createRepository({ countValuesOutsideOptions: vi.fn(async () => 1) }));

    await expect(
      inUse.service.update(context("admin"), fieldId, { options: ["Low"] }),
    ).rejects.toMatchObject({ status: 409, code: "CUSTOM_FIELD_OPTION_IN_USE" });

    const textField = setup(
      createRepository({
        findById: vi.fn(async () => field({ type: "text", options: [] })),
      }),
    );

    await expect(
      textField.service.update(context("admin"), fieldId, { options: ["Low"] }),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_OPTIONS_NOT_ALLOWED" });
  });

  it("stores typed values and rejects mismatched input", async () => {
    const { service, repository, events } = setup();

    const stored = await service.setValue(context("member"), cardId, fieldId, "High");

    expect(stored.value).toBe("High");
    expect(repository.upsertValue).toHaveBeenCalledWith(tenant, cardId, fieldId, {
      valueText: null,
      valueNumber: null,
      valueDate: null,
      valueOption: "High",
    });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "card.custom_field_changed" }),
    );

    await expect(
      service.setValue(context("member"), cardId, fieldId, "Urgent"),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_VALUE_INVALID" });

    const numberField = setup(
      createRepository({
        findById: vi.fn(async () => field({ type: "number", options: [] })),
      }),
    );

    await expect(
      numberField.service.setValue(context("member"), cardId, fieldId, "5"),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_VALUE_INVALID" });

    await expect(
      numberField.service.setValue(context("member"), cardId, fieldId, 12.5),
    ).resolves.toMatchObject({ value: 12.5 });

    const dateField = setup(
      createRepository({
        findById: vi.fn(async () => field({ type: "date", options: [] })),
      }),
    );

    await expect(
      dateField.service.setValue(context("member"), cardId, fieldId, "2026-02-31"),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_VALUE_INVALID" });
  });

  it("enforces required fields and project ownership", async () => {
    const required = setup(
      createRepository({
        findById: vi.fn(async () => field({ required: true })),
      }),
    );

    await expect(
      required.service.setValue(context("member"), cardId, fieldId, null),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_REQUIRED" });

    await expect(
      required.service.clearValue(context("member"), cardId, fieldId),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_REQUIRED" });

    const otherProject = setup(
      createRepository({
        findById: vi.fn(async () => field({ projectId: otherProjectId })),
      }),
    );

    await expect(
      otherProject.service.setValue(context("member"), cardId, fieldId, "High"),
    ).rejects.toMatchObject({ status: 400, code: "CUSTOM_FIELD_PROJECT_MISMATCH" });
  });

  it("clears optional values and publishes a change event", async () => {
    const { service, repository, events } = setup();

    await service.clearValue(context("member"), cardId, fieldId);

    expect(repository.deleteValue).toHaveBeenCalledWith(tenant, cardId, fieldId);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "card.custom_field_changed" }),
    );
  });
});
