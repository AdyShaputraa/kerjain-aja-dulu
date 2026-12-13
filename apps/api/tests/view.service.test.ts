import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";
import { createViewService, decodeViewCursor } from "../src/modules/views/view.service";

import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";
import type { ViewCardRecord, ViewServiceRepository } from "../src/modules/views/view.repository";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const labelId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const memberId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const fieldId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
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

function card(overrides: Partial<ViewCardRecord> = {}): ViewCardRecord {
  return {
    id: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    title: "Card",
    boardId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    boardName: "Board",
    listId: "ef0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    listName: "Todo",
    type: "task",
    dueDate: null,
    completedAt: null,
    updatedAt: now,
    assignees: [],
    labels: [],
    customFields: [],
    ...overrides,
  };
}

function createRepository(overrides: Partial<ViewServiceRepository> = {}): ViewServiceRepository {
  return {
    listMembers: vi.fn(async () => [
      {
        userId: memberId,
        email: "member@example.com",
        name: "Member",
        role: "member" as const,
      },
    ]),
    listOverrides: vi.fn(async () => []),
    listProjectLabels: vi.fn(async () => [
      {
        id: labelId,
        boardId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
        name: "Bug",
        color: "red",
        createdAt: now,
        updatedAt: now,
      },
    ]),
    listProjectCustomFields: vi.fn(async () => []),
    findActiveMemberIds: vi.fn(async (_tenant, ids) => ids),
    findProjectLabelIds: vi.fn(async (_tenant, _project, ids) => ids),
    findUserTimezone: vi.fn(async () => "Asia/Jakarta"),
    findOrganizationTimezone: vi.fn(async () => "UTC"),
    listView: vi.fn(async () => ({ cards: [card()], total: 1 })),
    listCalendar: vi.fn(async () => []),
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

function setup(repository: ViewServiceRepository = createRepository()) {
  const authorizer = createAuthorizer();

  return {
    service: createViewService({ repository, authorizer, now: () => now }),
    repository,
    authorizer,
  };
}

describe("view service", () => {
  it("resolves shared filters and paginates an assignee sort in memory", async () => {
    const alpha = card({
      id: "00000000-0000-4000-8000-000000000001",
      title: "Alpha",
      assignees: [{ userId: memberId, name: "Andi", email: "andi@example.com" }],
    });
    const zeta = card({
      id: "00000000-0000-4000-8000-000000000002",
      title: "Zeta",
      assignees: [{ userId: memberId, name: "Zoe", email: "zoe@example.com" }],
    });
    const unassigned = card({
      id: "00000000-0000-4000-8000-000000000003",
      title: "Aardvark",
    });
    const repository = createRepository({
      listView: vi.fn(async () => ({ cards: [zeta, unassigned, alpha], total: 3 })),
    });
    const { service } = setup(repository);

    const page = await service.list(context(), projectId, {
      assignee: [memberId],
      label: [labelId],
      due: "today",
      sort: "assignee",
      direction: "asc",
      limit: 2,
      timezone: "UTC",
    } as never);

    expect(page.cards.map((entry) => entry.title)).toEqual(["Alpha", "Zeta"]);
    expect(page.total).toBe(3);
    expect(decodeViewCursor(page.nextCursor ?? undefined)).toBe(2);
    expect(repository.listView).toHaveBeenCalledWith(
      tenant,
      projectId,
      {
        assigneeIds: [memberId],
        labelIds: [labelId],
        customFields: [],
        due: {
          from: new Date("2026-12-13T00:00:00.000Z"),
          to: new Date("2026-12-14T00:00:00.000Z"),
        },
      },
      { sort: "assignee", direction: "asc", limit: 2, offset: 0 },
    );
  });

  it("rejects invalid label filters, custom values, and cursors", async () => {
    const invalidLabel = setup(createRepository({ findProjectLabelIds: vi.fn(async () => []) }));

    await expect(
      invalidLabel.service.list(context(), projectId, {
        label: [labelId],
        sort: "title",
        direction: "asc",
        limit: 50,
      } as never),
    ).rejects.toMatchObject({ status: 400, code: "FILTER_LABEL_NOT_FOUND" });

    const invalidCustom = setup(
      createRepository({
        listProjectCustomFields: vi.fn(async () => [
          {
            id: fieldId,
            projectId,
            name: "Estimate",
            key: "estimate",
            type: "number" as const,
            options: [],
            required: false,
            position: "a0",
            createdAt: now,
            updatedAt: now,
          },
        ]),
      }),
    );

    await expect(
      invalidCustom.service.list(context(), projectId, {
        custom: { estimate: "abc" },
        sort: "title",
        direction: "asc",
        limit: 50,
      } as never),
    ).rejects.toMatchObject({ status: 400, code: "FILTER_CUSTOM_FIELD_INVALID" });

    const { service } = setup();

    await expect(
      service.list(context(), projectId, {
        sort: "title",
        direction: "asc",
        limit: 50,
        cursor: "not-a-cursor",
      } as never),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURSOR" });
  });

  it("groups calendar cards by the requested timezone without extra queries", async () => {
    const first = card({
      id: "00000000-0000-4000-8000-000000000004",
      title: "Late Dec 1",
      dueDate: new Date("2026-12-01T16:59:59.000Z"),
    });
    const second = card({
      id: "00000000-0000-4000-8000-000000000005",
      title: "Early Dec 2",
      dueDate: new Date("2026-12-01T17:00:00.000Z"),
    });
    const repository = createRepository({ listCalendar: vi.fn(async () => [first, second]) });
    const { service } = setup(repository);

    const calendar = await service.calendar(context(), projectId, {
      from: "2026-12-01",
      to: "2026-12-02",
      timezone: "Asia/Jakarta",
    });

    expect(calendar.days.map((day) => day.date)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(calendar.days[0]?.cards.map((entry) => entry.title)).toEqual(["Late Dec 1"]);
    expect(calendar.days[1]?.cards.map((entry) => entry.title)).toEqual(["Early Dec 2"]);
    expect(repository.listCalendar).toHaveBeenCalledWith(
      tenant,
      projectId,
      { assigneeIds: [], labelIds: [], customFields: [] },
      {
        from: new Date("2026-11-30T17:00:00.000Z"),
        to: new Date("2026-12-02T17:00:00.000Z"),
      },
    );
  });

  it("returns project members with effective roles and shared filter options", async () => {
    const repository = createRepository({
      listOverrides: vi.fn(async () => [{ userId: memberId, role: "viewer" as const }]),
    });
    const { service, authorizer } = setup(repository);

    const filters = await service.filters(context("admin"), projectId);

    expect(authorizer.authorize).toHaveBeenCalledWith(context("admin"), projectId, "content:read");
    expect(filters.members[0]).toMatchObject({
      userId: memberId,
      organizationRole: "member",
      overrideRole: "viewer",
      effectiveRole: "viewer",
      source: "project_override",
    });
    expect(filters.labels).toHaveLength(1);
  });

  it("falls back to the organization timezone when the user timezone is invalid", async () => {
    const repository = createRepository({
      findUserTimezone: vi.fn(async () => "Not/AZone"),
      findOrganizationTimezone: vi.fn(async () => "Asia/Jakarta"),
    });
    const { service } = setup(repository);

    const calendar = await service.calendar(context(), projectId, {
      from: "2026-12-01",
      to: "2026-12-01",
    });

    expect(calendar.timezone).toBe("Asia/Jakarta");
  });
});
