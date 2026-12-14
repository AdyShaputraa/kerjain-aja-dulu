import { AppError } from "../../lib/app-error.js";
import { CUSTOM_FIELD_NUMBER_MAX } from "../../lib/contracts/custom-fields.js";
import { isValidTimeZone } from "../../lib/contracts/views.js";
import {
  addLocalDays,
  localDateParts,
  startOfLocalDay,
  zonedMidnight,
} from "../../lib/timezone.js";
import { resolveEffectiveRole } from "../rbac/rbac.service.js";

import type { JsonCache } from "../../lib/cache.js";
import type { ProjectAccessMember } from "../../lib/contracts/projects.js";
import type {
  ViewCalendarQuery,
  ViewDue,
  ViewListQuery,
  ViewSortDirection,
} from "../../lib/contracts/views.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  ViewCardFilters,
  ViewCardRecord,
  ViewCustomFieldFilter,
  ViewCustomFieldRecord,
  ViewLabelRecord,
  ViewListResult,
  ViewServiceRepository,
} from "./view.repository.js";

export interface ViewServiceDeps {
  repository: ViewServiceRepository;
  authorizer: ProjectAuthorizer;
  cache?: JsonCache;
  cacheTtlSeconds?: number;
  now?: () => Date;
}

export interface ViewListPage extends ViewListResult {
  nextCursor: string | null;
  sort: ViewListQuery["sort"];
  direction: ViewSortDirection;
}

export interface ViewCalendarDay {
  date: string;
  cards: ViewCardRecord[];
}

export interface ViewCalendarResult {
  timezone: string;
  from: string;
  to: string;
  days: ViewCalendarDay[];
}

export interface ViewFiltersMetadata {
  members: ProjectAccessMember[];
  labels: ViewLabelRecord[];
  customFields: ViewCustomFieldRecord[];
}

export interface ViewService {
  filters(context: AuthContext, projectId: string): Promise<ViewFiltersMetadata>;
  list(context: AuthContext, projectId: string, query: ViewListQuery): Promise<ViewListPage>;
  calendar(
    context: AuthContext,
    projectId: string,
    query: ViewCalendarQuery,
  ): Promise<ViewCalendarResult>;
}

function invalidCursor(): AppError {
  return new AppError(400, "Validation Error", "The list cursor is invalid.", {
    code: "INVALID_CURSOR",
    errors: [{ path: "cursor", message: "Use the cursor returned by the previous page." }],
  });
}

export function encodeViewCursor(offset: number): string {
  return Buffer.from(`offset:${offset}`).toString("base64url");
}

export function decodeViewCursor(value: string | undefined): number {
  if (value === undefined) {
    return 0;
  }

  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");

    if (!decoded.startsWith("offset:")) {
      throw invalidCursor();
    }

    const offset = Number(decoded.slice("offset:".length));

    if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
      throw invalidCursor();
    }

    return offset;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw invalidCursor();
  }
}

function datePartsFromIso(value: string): { year: number; month: number; day: number } {
  const [year, month, day] = value.split("-").map(Number);

  return { year: year ?? 0, month: month ?? 1, day: day ?? 1 };
}

function dateOnlyFromParts(parts: { year: number; month: number; day: number }): string {
  return [
    String(parts.year).padStart(4, "0"),
    String(parts.month).padStart(2, "0"),
    String(parts.day).padStart(2, "0"),
  ].join("-");
}

function dueWindow(due: ViewDue | undefined, timezone: string, now: Date): ViewCardFilters["due"] {
  if (due === undefined) {
    return undefined;
  }

  if (due === "none") {
    return { none: true };
  }

  const start = startOfLocalDay(now, timezone);

  if (due === "overdue") {
    return { from: new Date(0), to: start };
  }

  return {
    from: start,
    to: addLocalDays(start, due === "today" ? 1 : 7, timezone),
  };
}

function invalidCustomFilter(message: string): AppError {
  return new AppError(400, "Validation Error", message, {
    code: "FILTER_CUSTOM_FIELD_INVALID",
    errors: [{ path: "custom", message }],
  });
}

function parseCustomFilter(
  field: { id: string; type: string; options: string[] },
  raw: string,
): ViewCustomFieldFilter | null {
  const value = raw.trim();

  if (value.length === 0) {
    return null;
  }

  if (field.type === "number") {
    const parsed = Number(value);

    if (!Number.isFinite(parsed) || Math.abs(parsed) > CUSTOM_FIELD_NUMBER_MAX) {
      throw invalidCustomFilter("The custom field number filter is invalid.");
    }

    return { fieldId: field.id, type: "number", value: parsed };
  }

  if (field.type === "date") {
    const parsed = new Date(`${value}T00:00:00.000Z`);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      throw invalidCustomFilter("The custom field date filter must use YYYY-MM-DD.");
    }

    return { fieldId: field.id, type: "date", value };
  }

  if (field.type === "select") {
    if (!field.options.includes(value)) {
      throw invalidCustomFilter("The custom field select filter is not a valid option.");
    }

    return { fieldId: field.id, type: "select", value };
  }

  return { fieldId: field.id, type: "text", value };
}

function assigneeName(card: ViewCardRecord): string {
  const first = card.assignees[0];

  return (first?.name ?? first?.email ?? "").toLowerCase();
}

function compareByAssignee(
  left: ViewCardRecord,
  right: ViewCardRecord,
  direction: ViewSortDirection,
): number {
  if (left.assignees.length === 0 && right.assignees.length > 0) {
    return 1;
  }

  if (right.assignees.length === 0 && left.assignees.length > 0) {
    return -1;
  }

  const compared = assigneeName(left).localeCompare(assigneeName(right));

  if (compared !== 0) {
    return direction === "asc" ? compared : -compared;
  }

  return left.title.localeCompare(right.title);
}

function rehydrateDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

function rehydrateNullableDate(value: unknown): Date | null {
  return value === null || value === undefined ? null : rehydrateDate(value);
}

function rehydrateViewPage(value: unknown): ViewListPage | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const page = value as ViewListPage;

  if (!Array.isArray(page.cards)) {
    return null;
  }

  return {
    ...page,
    cards: page.cards.map((card) => ({
      ...card,
      dueDate: rehydrateNullableDate(card.dueDate),
      completedAt: rehydrateNullableDate(card.completedAt),
      updatedAt: rehydrateDate(card.updatedAt),
      labels: card.labels.map((label) => ({
        ...label,
        createdAt: rehydrateDate(label.createdAt),
        updatedAt: rehydrateDate(label.updatedAt),
      })),
      customFields: card.customFields.map((field) => ({ ...field })),
    })),
  };
}

export function createViewService(deps: ViewServiceDeps): ViewService {
  const now = deps.now ?? (() => new Date());

  async function authorize(context: AuthContext, projectId: string): Promise<string> {
    const authorization = await deps.authorizer.authorize(context, projectId, "content:read");

    return authorization.projectId;
  }

  async function resolveTimezone(
    context: AuthContext,
    requested: string | undefined,
  ): Promise<string> {
    if (requested !== undefined) {
      return requested;
    }

    const userTimezone = await deps.repository.findUserTimezone(context.userId);

    if (userTimezone !== null && isValidTimeZone(userTimezone)) {
      return userTimezone;
    }

    return deps.repository.findOrganizationTimezone(context.tenant);
  }

  async function resolveFilters(
    context: AuthContext,
    projectId: string,
    query: Pick<ViewListQuery, "assignee" | "label" | "due" | "custom">,
    timezone: string,
  ): Promise<ViewCardFilters> {
    const assigneeIds = [...new Set(query.assignee ?? [])];
    const labelIds = [...new Set(query.label ?? [])];
    const activeMembers = await deps.repository.findActiveMemberIds(context.tenant, assigneeIds);

    if (activeMembers.length !== assigneeIds.length) {
      throw new AppError(400, "Validation Error", "An assignee filter is invalid.", {
        code: "FILTER_ASSIGNEE_NOT_FOUND",
        errors: [
          { path: "assignee", message: "Every assignee must be an active organization member." },
        ],
      });
    }

    const projectLabels = await deps.repository.findProjectLabelIds(
      context.tenant,
      projectId,
      labelIds,
    );

    if (projectLabels.length !== labelIds.length) {
      throw new AppError(400, "Validation Error", "A label filter is invalid.", {
        code: "FILTER_LABEL_NOT_FOUND",
        errors: [{ path: "label", message: "Every label must belong to this project." }],
      });
    }

    const customFields: ViewCustomFieldFilter[] = [];

    if (query.custom !== undefined) {
      const entries = Object.entries(query.custom);

      if (entries.length > 0) {
        const fields = await deps.repository.listProjectCustomFields(context.tenant, projectId);
        const byKey = new Map(fields.map((field) => [field.key, field]));

        for (const [key, raw] of entries) {
          const field = byKey.get(key);

          if (field === undefined) {
            continue;
          }

          const filter = parseCustomFilter(field, raw);

          if (filter !== null) {
            customFields.push(filter);
          }
        }
      }
    }

    return {
      assigneeIds,
      labelIds,
      customFields,
      ...(query.due === undefined ? {} : { due: dueWindow(query.due, timezone, now()) }),
    };
  }

  return {
    async filters(context, projectId) {
      const authorizedProjectId = await authorize(context, projectId);
      const [members, overrides, labels, customFields] = await Promise.all([
        deps.repository.listMembers(context.tenant),
        deps.repository.listOverrides(authorizedProjectId),
        deps.repository.listProjectLabels(context.tenant, authorizedProjectId),
        deps.repository.listProjectCustomFields(context.tenant, authorizedProjectId),
      ]);
      const overridesByUser = new Map(overrides.map((override) => [override.userId, override]));

      return {
        members: members.map((member) => {
          const effective = resolveEffectiveRole(
            member.role,
            overridesByUser.get(member.userId)?.role,
          );

          return {
            userId: member.userId,
            email: member.email,
            name: member.name,
            organizationRole: member.role,
            overrideRole: overridesByUser.get(member.userId)?.role ?? null,
            effectiveRole: effective.role,
            source: effective.source,
          };
        }),
        labels,
        customFields,
      };
    },

    async list(context, projectId, query) {
      const authorizedProjectId = await authorize(context, projectId);
      const cacheTtlSeconds = deps.cacheTtlSeconds ?? 0;
      const cacheKey = `views:list:${context.organizationId}:${context.userId}:${authorizedProjectId}:${JSON.stringify(query)}`;

      if (deps.cache && cacheTtlSeconds > 0) {
        const cached = rehydrateViewPage(await deps.cache.get<unknown>(cacheKey));

        if (cached) {
          return cached;
        }
      }

      const timezone = await resolveTimezone(context, query.timezone);
      const filters = await resolveFilters(context, authorizedProjectId, query, timezone);
      const offset = decodeViewCursor(query.cursor);
      const result = await deps.repository.listView(context.tenant, authorizedProjectId, filters, {
        sort: query.sort,
        direction: query.direction,
        limit: query.limit,
        offset,
      });

      let cards = result.cards;

      if (query.sort === "assignee") {
        cards = [...result.cards]
          .sort((left, right) => compareByAssignee(left, right, query.direction))
          .slice(offset, offset + query.limit);
      }

      const page: ViewListPage = {
        cards,
        total: result.total,
        nextCursor:
          offset + query.limit < result.total ? encodeViewCursor(offset + query.limit) : null,
        sort: query.sort,
        direction: query.direction,
      };

      if (deps.cache && cacheTtlSeconds > 0) {
        await deps.cache.set(cacheKey, page, cacheTtlSeconds);
      }

      return page;
    },

    async calendar(context, projectId, query) {
      const authorizedProjectId = await authorize(context, projectId);
      const timezone = await resolveTimezone(context, query.timezone);
      const filters = await resolveFilters(context, authorizedProjectId, query, timezone);
      const fromParts = datePartsFromIso(query.from);
      const toParts = datePartsFromIso(query.to);
      const from = zonedMidnight(fromParts, timezone);
      const to = addLocalDays(zonedMidnight(toParts, timezone), 1, timezone);
      const cards = await deps.repository.listCalendar(
        context.tenant,
        authorizedProjectId,
        filters,
        {
          from,
          to,
        },
      );
      const cardsByDate = new Map<string, ViewCardRecord[]>();

      for (const card of cards) {
        if (card.dueDate === null) {
          continue;
        }

        const date = dateOnlyFromParts(localDateParts(card.dueDate, timezone));
        const list = cardsByDate.get(date) ?? [];

        list.push(card);
        cardsByDate.set(date, list);
      }

      const days: ViewCalendarDay[] = [];
      const cursor = new Date(`${query.from}T00:00:00.000Z`);
      const last = new Date(`${query.to}T00:00:00.000Z`);

      while (cursor.getTime() <= last.getTime()) {
        const date = cursor.toISOString().slice(0, 10);

        days.push({ date, cards: cardsByDate.get(date) ?? [] });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }

      return { timezone, from: query.from, to: query.to, days };
    },
  };
}
