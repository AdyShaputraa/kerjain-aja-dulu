import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { ViewSortDirection, ViewSortField } from "../../lib/contracts/views.js";
import type { OrganizationRole } from "../rbac/rbac.policy.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { CardType, CustomFieldType, Prisma } from "@prisma/client";

export interface ViewMemberRecord {
  userId: string;
  email: string;
  name: string | null;
  role: OrganizationRole;
}

export interface ViewOverrideRecord {
  userId: string;
  role: OrganizationRole;
}

export interface ViewLabelRecord {
  id: string;
  boardId: string;
  name: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ViewCustomFieldRecord {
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

export interface ViewAssigneeRecord {
  userId: string;
  name: string | null;
  email: string;
}

export interface ViewCardCustomFieldRecord {
  id: string;
  key: string;
  name: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  value: string | number | null;
}

export interface ViewCardRecord {
  id: string;
  title: string;
  boardId: string;
  boardName: string;
  listId: string;
  listName: string;
  type: CardType;
  dueDate: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
  assignees: ViewAssigneeRecord[];
  labels: ViewLabelRecord[];
  customFields: ViewCardCustomFieldRecord[];
}

export interface ViewCustomFieldFilter {
  fieldId: string;
  type: CustomFieldType;
  value: string | number;
}

export interface ViewCardFilters {
  assigneeIds: string[];
  labelIds: string[];
  due?: { from: Date; to: Date } | { none: true };
  customFields: ViewCustomFieldFilter[];
}

export interface ViewListOptions {
  sort: ViewSortField;
  direction: ViewSortDirection;
  limit: number;
  offset: number;
}

export interface ViewListResult {
  cards: ViewCardRecord[];
  total: number;
}

export interface ViewCalendarRange {
  from: Date;
  to: Date;
}

export interface ViewServiceRepository {
  listMembers(tenant: TenantContext): Promise<ViewMemberRecord[]>;
  listOverrides(projectId: string): Promise<ViewOverrideRecord[]>;
  listProjectLabels(tenant: TenantContext, projectId: string): Promise<ViewLabelRecord[]>;
  listProjectCustomFields(
    tenant: TenantContext,
    projectId: string,
  ): Promise<ViewCustomFieldRecord[]>;
  findActiveMemberIds(tenant: TenantContext, userIds: string[]): Promise<string[]>;
  findProjectLabelIds(
    tenant: TenantContext,
    projectId: string,
    labelIds: string[],
  ): Promise<string[]>;
  findUserTimezone(userId: string): Promise<string | null>;
  findOrganizationTimezone(tenant: TenantContext): Promise<string>;
  listView(
    tenant: TenantContext,
    projectId: string,
    filters: ViewCardFilters,
    options: ViewListOptions,
  ): Promise<ViewListResult>;
  listCalendar(
    tenant: TenantContext,
    projectId: string,
    filters: ViewCardFilters,
    range: ViewCalendarRange,
  ): Promise<ViewCardRecord[]>;
}

const viewCardSelect = {
  id: true,
  title: true,
  boardId: true,
  listId: true,
  type: true,
  dueDate: true,
  completedAt: true,
  updatedAt: true,
  board: { select: { name: true } },
  list: { select: { name: true } },
  assignees: {
    orderBy: { createdAt: "asc" },
    select: {
      userId: true,
      user: { select: { name: true, email: true } },
    },
  },
  labels: {
    orderBy: { createdAt: "asc" },
    select: {
      label: {
        select: {
          id: true,
          boardId: true,
          name: true,
          color: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  },
  customFieldValues: {
    select: {
      valueText: true,
      valueNumber: true,
      valueDate: true,
      valueOption: true,
      field: {
        select: {
          id: true,
          key: true,
          name: true,
          type: true,
          options: true,
          required: true,
          position: true,
        },
      },
    },
  },
} satisfies Prisma.CardSelect;

type ViewCardRow = Prisma.CardGetPayload<{ select: typeof viewCardSelect }>;

function optionsFromJson(value: Prisma.JsonValue): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((entry): entry is string => typeof entry === "string");
}

function cardFieldValue(
  type: CustomFieldType,
  value: {
    valueText: string | null;
    valueNumber: Prisma.Decimal | null;
    valueDate: Date | null;
    valueOption: string | null;
  },
): string | number | null {
  if (type === "text") {
    return value.valueText;
  }

  if (type === "number") {
    return value.valueNumber === null ? null : Number(value.valueNumber);
  }

  if (type === "date") {
    return value.valueDate === null ? null : value.valueDate.toISOString().slice(0, 10);
  }

  return value.valueOption;
}

function mapCard(row: ViewCardRow): ViewCardRecord {
  const customFields = [...row.customFieldValues]
    .sort((left, right) => left.field.position.localeCompare(right.field.position))
    .map((value) => ({
      id: value.field.id,
      key: value.field.key,
      name: value.field.name,
      type: value.field.type,
      options: optionsFromJson(value.field.options),
      required: value.field.required,
      value: cardFieldValue(value.field.type, value),
    }));

  return {
    id: row.id,
    title: row.title,
    boardId: row.boardId,
    boardName: row.board.name,
    listId: row.listId,
    listName: row.list.name,
    type: row.type,
    dueDate: row.dueDate,
    completedAt: row.completedAt,
    updatedAt: row.updatedAt,
    assignees: row.assignees.map((assignee) => ({
      userId: assignee.userId,
      name: assignee.user.name,
      email: assignee.user.email,
    })),
    labels: row.labels.map(({ label }) => label),
    customFields,
  };
}

function customFieldClause(filter: ViewCustomFieldFilter): Prisma.CardWhereInput {
  if (filter.type === "number") {
    return {
      customFieldValues: {
        some: { fieldId: filter.fieldId, valueNumber: filter.value as number },
      },
    };
  }

  if (filter.type === "date") {
    const start = new Date(`${filter.value as string}T00:00:00.000Z`);

    return {
      customFieldValues: {
        some: {
          fieldId: filter.fieldId,
          valueDate: { gte: start, lt: new Date(start.getTime() + 24 * 60 * 60 * 1000) },
        },
      },
    };
  }

  if (filter.type === "select") {
    return {
      customFieldValues: {
        some: { fieldId: filter.fieldId, valueOption: filter.value as string },
      },
    };
  }

  return {
    customFieldValues: {
      some: {
        fieldId: filter.fieldId,
        valueText: { contains: filter.value as string, mode: "insensitive" },
      },
    },
  };
}

function viewCardWhere(
  tenant: TenantContext,
  projectId: string,
  filters: ViewCardFilters,
): Prisma.CardWhereInput {
  const and: Prisma.CardWhereInput[] = [];

  for (const filter of filters.customFields) {
    and.push(customFieldClause(filter));
  }

  if (filters.due !== undefined) {
    and.push(
      "none" in filters.due
        ? { dueDate: null }
        : { dueDate: { gte: filters.due.from, lt: filters.due.to } },
    );
  }

  return {
    ...tenantWhere(tenant),
    deletedAt: null,
    parentCardId: null,
    board: { projectId, deletedAt: null, archivedAt: null },
    list: { archivedAt: null },
    ...(filters.assigneeIds.length > 0
      ? { assignees: { some: { userId: { in: filters.assigneeIds } } } }
      : {}),
    ...(filters.labelIds.length > 0
      ? { labels: { some: { labelId: { in: filters.labelIds } } } }
      : {}),
    ...(and.length > 0 ? { AND: and } : {}),
  };
}

function orderByFor(
  sort: ViewSortField,
  direction: ViewSortDirection,
): Prisma.CardOrderByWithRelationInput[] {
  if (sort === "title") {
    return [{ title: direction }, { id: "asc" }];
  }

  if (sort === "due_date") {
    return [{ dueDate: { sort: direction, nulls: "last" } }, { id: "asc" }];
  }

  if (sort === "status") {
    return [
      { completedAt: { sort: direction, nulls: direction === "asc" ? "first" : "last" } },
      { id: "asc" },
    ];
  }

  if (sort === "assignee") {
    return [{ title: "asc" }, { id: "asc" }];
  }

  return [{ updatedAt: direction }, { id: "asc" }];
}

export const viewServiceRepository: ViewServiceRepository = {
  async listMembers(tenant) {
    const members = await prisma.membership.findMany({
      where: {
        ...tenantWhere(tenant),
        status: "active",
        user: { deletedAt: null },
      },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        userId: true,
        role: true,
        user: { select: { email: true, name: true } },
      },
    });

    return members.map((member) => ({
      userId: member.userId,
      email: member.user.email,
      name: member.user.name,
      role: member.role,
    }));
  },

  listOverrides(projectId) {
    return prisma.projectMembership.findMany({
      where: { projectId },
      select: { userId: true, role: true },
    });
  },

  async listProjectLabels(tenant, projectId) {
    return prisma.label.findMany({
      where: {
        ...tenantWhere(tenant),
        board: { projectId, deletedAt: null, archivedAt: null },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: {
        id: true,
        boardId: true,
        name: true,
        color: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  async listProjectCustomFields(tenant, projectId) {
    const fields = await prisma.customField.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
        project: { deletedAt: null },
      },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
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
      },
    });

    return fields.map((field) => ({
      ...field,
      options: optionsFromJson(field.options),
    }));
  },

  async findActiveMemberIds(tenant, userIds) {
    if (userIds.length === 0) {
      return [];
    }

    const memberships = await prisma.membership.findMany({
      where: {
        ...tenantWhere(tenant),
        userId: { in: userIds },
        status: "active",
        user: { deletedAt: null },
      },
      select: { userId: true },
    });

    return memberships.map((membership) => membership.userId);
  },

  async findProjectLabelIds(tenant, projectId, labelIds) {
    if (labelIds.length === 0) {
      return [];
    }

    const labels = await prisma.label.findMany({
      where: {
        ...tenantWhere(tenant),
        id: { in: labelIds },
        board: { projectId, deletedAt: null, archivedAt: null },
      },
      select: { id: true },
    });

    return labels.map((label) => label.id);
  },

  async findUserTimezone(userId) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { timezone: true },
    });

    return user?.timezone ?? null;
  },

  async findOrganizationTimezone(tenant) {
    const organization = await prisma.organization.findFirst({
      where: { id: tenant.organizationId, deletedAt: null },
      select: { timezone: true },
    });

    return organization?.timezone ?? "UTC";
  },

  async listView(tenant, projectId, filters, options) {
    const where = viewCardWhere(tenant, projectId, filters);

    if (options.sort === "assignee") {
      const rows = await prisma.card.findMany({
        where,
        orderBy: orderByFor(options.sort, options.direction),
        select: viewCardSelect,
      });

      return { cards: rows.map(mapCard), total: rows.length };
    }

    const [rows, total] = await prisma.$transaction([
      prisma.card.findMany({
        where,
        orderBy: orderByFor(options.sort, options.direction),
        skip: options.offset,
        take: options.limit,
        select: viewCardSelect,
      }),
      prisma.card.count({ where }),
    ]);

    return { cards: rows.map(mapCard), total };
  },

  async listCalendar(tenant, projectId, filters, range) {
    const where = viewCardWhere(tenant, projectId, filters);
    const and = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
    const rows = await prisma.card.findMany({
      where: {
        ...where,
        AND: [...and, { dueDate: { gte: range.from, lt: range.to } }],
      },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      select: viewCardSelect,
    });

    return rows.map(mapCard);
  },
};
