import { AppError } from "../../lib/app-error.js";
import {
  CUSTOM_FIELD_KEY_MAX,
  CUSTOM_FIELD_NAME_MAX,
  CUSTOM_FIELD_NUMBER_MAX,
  CUSTOM_FIELD_OPTION_MAX,
  CUSTOM_FIELD_OPTIONS_MAX,
  CUSTOM_FIELD_TEXT_MAX,
} from "../../lib/contracts/custom-fields.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CreateCustomFieldRequest,
  CustomFieldType,
  CustomFieldValueInput,
  UpdateCustomFieldRequest,
} from "../../lib/contracts/custom-fields.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CreateCustomFieldRecordInput,
  CustomFieldCardRecord,
  CustomFieldProjectRecord,
  CustomFieldRecord,
  CustomFieldServiceRepository,
  CustomFieldValueColumns,
  CustomFieldValueRecord,
  UpdateCustomFieldRecordInput,
} from "./custom-field.repository.js";

export interface CustomFieldEntryRecord extends CustomFieldRecord {
  value: string | number | null;
}

export interface CustomFieldServiceDeps {
  repository: CustomFieldServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface CustomFieldService {
  list(context: AuthContext, projectId: string): Promise<CustomFieldRecord[]>;
  create(
    context: AuthContext,
    projectId: string,
    input: CreateCustomFieldRequest,
  ): Promise<CustomFieldRecord>;
  update(
    context: AuthContext,
    fieldId: string,
    input: UpdateCustomFieldRequest,
  ): Promise<CustomFieldRecord>;
  remove(context: AuthContext, fieldId: string): Promise<void>;
  setValue(
    context: AuthContext,
    cardId: string,
    fieldId: string,
    value: CustomFieldValueInput,
  ): Promise<CustomFieldEntryRecord>;
  clearValue(context: AuthContext, cardId: string, fieldId: string): Promise<void>;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function validationError(detail: string, code: string, path: string, message = detail): AppError {
  return new AppError(400, "Validation Error", detail, {
    code,
    errors: [{ path, message }],
  });
}

const keyTakenError = (): AppError =>
  new AppError(409, "Conflict", "The custom field key is already used in this project.", {
    code: "CUSTOM_FIELD_KEY_TAKEN",
    errors: [{ path: "key", message: "Choose a different field key." }],
  });

const optionInUseError = (): AppError =>
  new AppError(409, "Conflict", "A removed option is still used by cards in this project.", {
    code: "CUSTOM_FIELD_OPTION_IN_USE",
    errors: [{ path: "options", message: "Clear the values that use this option first." }],
  });

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

function normalizeOptions(options: string[]): string[] {
  const normalized: string[] = [];
  const seen = new Set<string>();

  for (const option of options) {
    const trimmed = option.trim();

    if (trimmed.length === 0) {
      throw validationError(
        "Custom field options cannot be empty.",
        "CUSTOM_FIELD_OPTION_INVALID",
        "options",
      );
    }

    if (trimmed.length > CUSTOM_FIELD_OPTION_MAX) {
      throw validationError(
        `Options must be at most ${CUSTOM_FIELD_OPTION_MAX} characters.`,
        "CUSTOM_FIELD_OPTION_INVALID",
        "options",
      );
    }

    const key = trimmed.toLowerCase();

    if (seen.has(key)) {
      throw validationError(
        "Custom field options must be unique.",
        "CUSTOM_FIELD_OPTION_DUPLICATE",
        "options",
      );
    }

    seen.add(key);
    normalized.push(trimmed);
  }

  if (normalized.length > CUSTOM_FIELD_OPTIONS_MAX) {
    throw validationError(
      `A field can have at most ${CUSTOM_FIELD_OPTIONS_MAX} options.`,
      "CUSTOM_FIELD_OPTION_INVALID",
      "options",
    );
  }

  return normalized;
}

function validateDefinition(
  type: CustomFieldType,
  options: string[],
  name: string,
  key: string,
): void {
  if (name.length === 0 || name.length > CUSTOM_FIELD_NAME_MAX) {
    throw validationError(
      `Field name must be between 1 and ${CUSTOM_FIELD_NAME_MAX} characters.`,
      "CUSTOM_FIELD_NAME_INVALID",
      "name",
    );
  }

  if (key.length === 0 || key.length > CUSTOM_FIELD_KEY_MAX || !/^[a-z0-9_]+$/.test(key)) {
    throw validationError(
      "Field key must contain only lowercase letters, numbers, and underscores.",
      "CUSTOM_FIELD_KEY_INVALID",
      "key",
    );
  }

  if (type === "select" && options.length === 0) {
    throw validationError(
      "Select fields need at least one option.",
      "CUSTOM_FIELD_OPTIONS_REQUIRED",
      "options",
    );
  }

  if (type !== "select" && options.length > 0) {
    throw validationError(
      "Only select fields can define options.",
      "CUSTOM_FIELD_OPTIONS_NOT_ALLOWED",
      "options",
    );
  }
}

function parseDateOnly(value: string): Date {
  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw validationError(
      "Date values must be a valid ISO 8601 date (YYYY-MM-DD).",
      "CUSTOM_FIELD_VALUE_INVALID",
      "value",
    );
  }

  return parsed;
}

function formatDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function valueColumns(
  type: CustomFieldType,
  value: CustomFieldValueInput,
  options: string[],
): CustomFieldValueColumns {
  if (value === null) {
    return { valueText: null, valueNumber: null, valueDate: null, valueOption: null };
  }

  if (type === "text") {
    if (typeof value !== "string") {
      throw validationError(
        "Text fields require a text value.",
        "CUSTOM_FIELD_VALUE_INVALID",
        "value",
      );
    }

    const trimmed = value.trim();

    if (trimmed.length > CUSTOM_FIELD_TEXT_MAX) {
      throw validationError(
        `Text values must be at most ${CUSTOM_FIELD_TEXT_MAX} characters.`,
        "CUSTOM_FIELD_VALUE_INVALID",
        "value",
      );
    }

    return {
      valueText: trimmed.length > 0 ? trimmed : null,
      valueNumber: null,
      valueDate: null,
      valueOption: null,
    };
  }

  if (type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw validationError(
        "Number fields require a numeric value.",
        "CUSTOM_FIELD_VALUE_INVALID",
        "value",
      );
    }

    if (Math.abs(value) > CUSTOM_FIELD_NUMBER_MAX) {
      throw validationError(
        `Number values must be at most ${CUSTOM_FIELD_NUMBER_MAX}.`,
        "CUSTOM_FIELD_VALUE_INVALID",
        "value",
      );
    }

    return {
      valueText: null,
      valueNumber: value,
      valueDate: null,
      valueOption: null,
    };
  }

  if (type === "date") {
    if (typeof value !== "string" || !DATE_ONLY.test(value)) {
      throw validationError(
        "Date fields require a YYYY-MM-DD value.",
        "CUSTOM_FIELD_VALUE_INVALID",
        "value",
      );
    }

    return {
      valueText: null,
      valueNumber: null,
      valueDate: parseDateOnly(value),
      valueOption: null,
    };
  }

  if (typeof value !== "string" || !options.includes(value)) {
    throw validationError(
      "Select fields require one of the configured options.",
      "CUSTOM_FIELD_VALUE_INVALID",
      "value",
    );
  }

  return {
    valueText: null,
    valueNumber: null,
    valueDate: null,
    valueOption: value,
  };
}

function entryValue(
  field: CustomFieldRecord,
  value: CustomFieldValueRecord | null,
): string | number | null {
  if (value === null) {
    return null;
  }

  if (field.type === "text") {
    return value.valueText;
  }

  if (field.type === "number") {
    return value.valueNumber;
  }

  if (field.type === "date") {
    return value.valueDate === null ? null : formatDateOnly(value.valueDate);
  }

  return value.valueOption;
}

function isCleared(value: CustomFieldValueInput): boolean {
  return value === null || (typeof value === "string" && value.trim().length === 0);
}

export function createCustomFieldService(deps: CustomFieldServiceDeps): CustomFieldService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadProject(
    context: AuthContext,
    projectId: string,
  ): Promise<CustomFieldProjectRecord> {
    return requireTenantResource(await deps.repository.findProject(context.tenant, projectId));
  }

  async function loadField(context: AuthContext, fieldId: string): Promise<CustomFieldRecord> {
    return requireTenantResource(await deps.repository.findById(context.tenant, fieldId));
  }

  async function loadCard(context: AuthContext, cardId: string): Promise<CustomFieldCardRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function assertKeyAvailable(
    tenant: AuthContext["tenant"],
    projectId: string,
    key: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await deps.repository.findByKey(tenant, projectId, key);

    if (existing !== null && existing.id !== excludeId) {
      throw keyTakenError();
    }
  }

  function publishFieldEvent(
    name: DomainEventName,
    context: AuthContext,
    field: CustomFieldRecord,
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? field.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: field.id,
        version: version.toISOString(),
        projectId: field.projectId,
        fieldId: field.id,
        key: field.key,
        type: field.type,
      },
      dedupeKey: `${name}:${field.id}:${version.toISOString()}`,
    });
  }

  async function requireValueField(
    context: AuthContext,
    card: CustomFieldCardRecord,
    fieldId: string,
  ): Promise<CustomFieldRecord> {
    const field = await loadField(context, fieldId);

    if (field.projectId !== card.projectId) {
      throw new AppError(400, "Validation Error", "The field belongs to another project.", {
        code: "CUSTOM_FIELD_PROJECT_MISMATCH",
        errors: [{ path: "fieldId", message: "Choose a field from this card's project." }],
      });
    }

    return field;
  }

  function publishValueEvent(
    context: AuthContext,
    card: CustomFieldCardRecord,
    field: CustomFieldRecord,
    updatedAt: Date,
  ): void {
    events?.publish({
      name: "card.custom_field_changed",
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: updatedAt,
      payload: {
        entityId: card.id,
        version: updatedAt.toISOString(),
        boardId: card.boardId,
        projectId: card.projectId,
        cardId: card.id,
        fieldId: field.id,
        fieldKey: field.key,
      },
      dedupeKey: `card.custom_field_changed:${card.id}:${field.id}:${updatedAt.toISOString()}`,
    });
  }

  return {
    async list(context, projectId) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "custom_field:read");

      return deps.repository.list(context.tenant, project.id);
    },

    async create(context, projectId, input) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "custom_field:manage");

      if (project.archivedAt !== null) {
        throw new AppError(409, "Conflict", "The project is archived.", {
          code: "PROJECT_ARCHIVED",
        });
      }

      const name = input.name.trim();
      const key = input.key.trim().toLowerCase();
      const options = normalizeOptions(input.options ?? []);
      const type = input.type;

      validateDefinition(type, options, name, key);
      await assertKeyAvailable(context.tenant, project.id, key);

      let field: CustomFieldRecord;

      try {
        field = await deps.repository.create(context.tenant, project.id, {
          name,
          key,
          type,
          options,
          required: input.required ?? false,
        } satisfies CreateCustomFieldRecordInput);
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw keyTakenError();
        }

        throw error;
      }

      publishFieldEvent("custom_field.created", context, field, field.createdAt);

      return field;
    },

    async update(context, fieldId, input) {
      const field = await loadField(context, fieldId);

      await deps.authorizer.authorize(context, field.projectId, "custom_field:manage");

      const type = input.type ?? field.type;
      const nextOptions =
        input.options !== undefined ? normalizeOptions(input.options) : field.options;

      if (type !== "select" && input.options !== undefined && nextOptions.length > 0) {
        throw validationError(
          "Only select fields can define options.",
          "CUSTOM_FIELD_OPTIONS_NOT_ALLOWED",
          "options",
        );
      }

      const options = type === "select" ? nextOptions : [];
      const name = input.name !== undefined ? input.name.trim() : field.name;
      const key = input.key !== undefined ? input.key.trim().toLowerCase() : field.key;

      validateDefinition(type, options, name, key);

      if (type !== field.type) {
        const values = await deps.repository.countValues(context.tenant, fieldId);

        if (values > 0) {
          throw new AppError(409, "Conflict", "The field type cannot change while values exist.", {
            code: "CUSTOM_FIELD_TYPE_LOCKED",
            errors: [
              { path: "type", message: "Delete the existing values before changing the type." },
            ],
          });
        }
      }

      if (input.options !== undefined && field.type === "select" && type === "select") {
        const outside = await deps.repository.countValuesOutsideOptions(
          context.tenant,
          fieldId,
          options,
        );

        if (outside > 0) {
          throw optionInUseError();
        }
      }

      if (key !== field.key) {
        await assertKeyAvailable(context.tenant, field.projectId, key, field.id);
      }

      let updated: CustomFieldRecord | null;

      try {
        updated = await deps.repository.update(context.tenant, fieldId, {
          name,
          key,
          type,
          options,
          ...(input.required !== undefined ? { required: input.required } : {}),
        } satisfies UpdateCustomFieldRecordInput);
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw keyTakenError();
        }

        throw error;
      }

      const record = requireTenantResource(updated);

      publishFieldEvent("custom_field.updated", context, record);

      return record;
    },

    async remove(context, fieldId) {
      const field = await loadField(context, fieldId);

      await deps.authorizer.authorize(context, field.projectId, "custom_field:manage");

      const deleted = await deps.repository.delete(context.tenant, fieldId);

      if (!deleted) {
        requireTenantResource(null);
      }

      publishFieldEvent("custom_field.deleted", context, field, now());
    },

    async setValue(context, cardId, fieldId, value) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "custom_field:write");

      const field = await requireValueField(context, card, fieldId);

      if (isCleared(value)) {
        if (field.required) {
          throw validationError(
            "A required custom field cannot be cleared.",
            "CUSTOM_FIELD_REQUIRED",
            "value",
          );
        }

        await deps.repository.deleteValue(context.tenant, card.id, field.id);
        publishValueEvent(context, card, field, now());

        return { ...field, value: null };
      }

      const columns = valueColumns(field.type, value, field.options);

      if (
        columns.valueText === null &&
        columns.valueNumber === null &&
        columns.valueDate === null &&
        columns.valueOption === null
      ) {
        if (field.required) {
          throw validationError(
            "A required custom field cannot be empty.",
            "CUSTOM_FIELD_REQUIRED",
            "value",
          );
        }

        await deps.repository.deleteValue(context.tenant, card.id, field.id);
        publishValueEvent(context, card, field, now());

        return { ...field, value: null };
      }

      const stored = await deps.repository.upsertValue(context.tenant, card.id, field.id, columns);

      publishValueEvent(context, card, field, stored.updatedAt);

      return { ...field, value: entryValue(field, stored) };
    },

    async clearValue(context, cardId, fieldId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "custom_field:write");

      const field = await requireValueField(context, card, fieldId);

      if (field.required) {
        throw validationError(
          "A required custom field cannot be cleared.",
          "CUSTOM_FIELD_REQUIRED",
          "value",
        );
      }

      const deleted = await deps.repository.deleteValue(context.tenant, card.id, field.id);

      if (deleted) {
        publishValueEvent(context, card, field, now());
      }
    },
  };
}
