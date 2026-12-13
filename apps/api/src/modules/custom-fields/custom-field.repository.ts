import { positionBetween } from "../../lib/fractional-index.js";
import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { CustomFieldType, Prisma } from "@prisma/client";

export interface CustomFieldProjectRecord {
  id: string;
  archivedAt: Date | null;
}

export interface CustomFieldRecord {
  id: string;
  projectId: string;
  name: string;
  key: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  position: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomFieldCardRecord {
  id: string;
  projectId: string;
  boardId: string;
  listArchivedAt: Date | null;
}

export interface CustomFieldValueColumns {
  valueText: string | null;
  valueNumber: number | null;
  valueDate: Date | null;
  valueOption: string | null;
}

export interface CustomFieldValueRecord extends CustomFieldValueColumns {
  id: string;
  cardId: string;
  fieldId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCustomFieldRecordInput {
  name: string;
  key: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
}

export interface UpdateCustomFieldRecordInput {
  name?: string;
  key?: string;
  type?: CustomFieldType;
  options?: string[];
  required?: boolean;
}

export interface CustomFieldServiceRepository {
  findProject(tenant: TenantContext, projectId: string): Promise<CustomFieldProjectRecord | null>;
  list(tenant: TenantContext, projectId: string): Promise<CustomFieldRecord[]>;
  findById(tenant: TenantContext, fieldId: string): Promise<CustomFieldRecord | null>;
  findByKey(
    tenant: TenantContext,
    projectId: string,
    key: string,
  ): Promise<CustomFieldRecord | null>;
  create(
    tenant: TenantContext,
    projectId: string,
    input: CreateCustomFieldRecordInput,
  ): Promise<CustomFieldRecord>;
  update(
    tenant: TenantContext,
    fieldId: string,
    input: UpdateCustomFieldRecordInput,
  ): Promise<CustomFieldRecord | null>;
  delete(tenant: TenantContext, fieldId: string): Promise<boolean>;
  countValuesOutsideOptions(
    tenant: TenantContext,
    fieldId: string,
    options: string[],
  ): Promise<number>;
  countValues(tenant: TenantContext, fieldId: string): Promise<number>;
  findCard(tenant: TenantContext, cardId: string): Promise<CustomFieldCardRecord | null>;
  upsertValue(
    tenant: TenantContext,
    cardId: string,
    fieldId: string,
    value: CustomFieldValueColumns,
  ): Promise<CustomFieldValueRecord>;
  deleteValue(tenant: TenantContext, cardId: string, fieldId: string): Promise<boolean>;
}

const customFieldSelect = {
  id: true,
  projectId: true,
  name: true,
  key: true,
  type: true,
  options: true,
  required: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CustomFieldSelect;

const customFieldValueSelect = {
  id: true,
  cardId: true,
  fieldId: true,
  valueText: true,
  valueNumber: true,
  valueDate: true,
  valueOption: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CustomFieldValueSelect;

function optionsFromJson(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((entry): entry is string => typeof entry === "string");
}

function mapCustomField(field: {
  id: string;
  projectId: string;
  name: string;
  key: string;
  type: CustomFieldType;
  options: Prisma.JsonValue;
  required: boolean;
  position: string;
  createdAt: Date;
  updatedAt: Date;
}): CustomFieldRecord {
  return {
    ...field,
    options: optionsFromJson(field.options),
  };
}

function mapValue(value: {
  id: string;
  cardId: string;
  fieldId: string;
  valueText: string | null;
  valueNumber: Prisma.Decimal | null;
  valueDate: Date | null;
  valueOption: string | null;
  createdAt: Date;
  updatedAt: Date;
}): CustomFieldValueRecord {
  return {
    ...value,
    valueNumber: value.valueNumber === null ? null : Number(value.valueNumber),
  };
}

export const customFieldServiceRepository: CustomFieldServiceRepository = {
  findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      select: { id: true, archivedAt: true },
    });
  },

  async list(tenant, projectId) {
    const fields = await prisma.customField.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
        project: { deletedAt: null },
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: customFieldSelect,
    });

    return fields.map(mapCustomField);
  },

  async findById(tenant, fieldId) {
    const field = await prisma.customField.findFirst({
      where: {
        id: fieldId,
        ...tenantWhere(tenant),
        project: { deletedAt: null },
      },
      select: customFieldSelect,
    });

    return field ? mapCustomField(field) : null;
  },

  async findByKey(tenant, projectId, key) {
    const field = await prisma.customField.findFirst({
      where: {
        ...tenantWhere(tenant),
        projectId,
        key,
        project: { deletedAt: null },
      },
      select: customFieldSelect,
    });

    return field ? mapCustomField(field) : null;
  },

  async create(tenant, projectId, input) {
    const last = await prisma.customField.findFirst({
      where: {
        ...tenantWhere(tenant),
        projectId,
      },
      orderBy: { position: "desc" },
      select: { position: true },
    });

    const field = await prisma.customField.create({
      data: {
        ...tenantWhere(tenant),
        projectId,
        name: input.name,
        key: input.key,
        type: input.type,
        options: input.options,
        required: input.required,
        position: positionBetween(last?.position ?? null, null),
      },
      select: customFieldSelect,
    });

    return mapCustomField(field);
  },

  async update(tenant, fieldId, input) {
    const result = await prisma.customField.updateMany({
      where: {
        id: fieldId,
        ...tenantWhere(tenant),
        project: { deletedAt: null },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.key !== undefined ? { key: input.key } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.options !== undefined ? { options: input.options } : {}),
        ...(input.required !== undefined ? { required: input.required } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return this.findById(tenant, fieldId);
  },

  async delete(tenant, fieldId) {
    const result = await prisma.customField.deleteMany({
      where: {
        id: fieldId,
        ...tenantWhere(tenant),
      },
    });

    return result.count > 0;
  },

  async countValuesOutsideOptions(tenant, fieldId, options) {
    return prisma.customFieldValue.count({
      where: {
        ...tenantWhere(tenant),
        fieldId,
        valueOption: { notIn: options },
      },
    });
  },

  async countValues(tenant, fieldId) {
    return prisma.customFieldValue.count({
      where: {
        ...tenantWhere(tenant),
        fieldId,
      },
    });
  },

  async findCard(tenant, cardId) {
    const card = await prisma.card.findFirst({
      where: {
        id: cardId,
        ...tenantWhere(tenant),
        deletedAt: null,
        list: { board: { deletedAt: null } },
      },
      select: {
        id: true,
        boardId: true,
        list: { select: { archivedAt: true, board: { select: { projectId: true } } } },
      },
    });

    if (!card) {
      return null;
    }

    return {
      id: card.id,
      boardId: card.boardId,
      projectId: card.list.board.projectId,
      listArchivedAt: card.list.archivedAt,
    };
  },

  async upsertValue(tenant, cardId, fieldId, value) {
    const result = await prisma.customFieldValue.upsert({
      where: { cardId_fieldId: { cardId, fieldId } },
      update: {
        valueText: value.valueText,
        valueNumber: value.valueNumber,
        valueDate: value.valueDate,
        valueOption: value.valueOption,
      },
      create: {
        ...tenantWhere(tenant),
        cardId,
        fieldId,
        valueText: value.valueText,
        valueNumber: value.valueNumber,
        valueDate: value.valueDate,
        valueOption: value.valueOption,
      },
      select: customFieldValueSelect,
    });

    return mapValue(result);
  },

  async deleteValue(tenant, cardId, fieldId) {
    const result = await prisma.customFieldValue.deleteMany({
      where: {
        ...tenantWhere(tenant),
        cardId,
        fieldId,
      },
    });

    return result.count > 0;
  },
};
