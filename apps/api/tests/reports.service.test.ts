import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";
import { createReportsService } from "../src/modules/reports/reports.service";

import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type {
  BurndownRecord,
  ReportsServiceRepository,
} from "../src/modules/reports/reports.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const otherProjectId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const sprintId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-01-03T12:00:00.000Z");

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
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

function burndownRecord(overrides: Partial<BurndownRecord> = {}): BurndownRecord {
  return {
    sprint: {
      id: sprintId,
      projectId,
      name: "Sprint 1",
      status: "active",
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2026-01-05T00:00:00.000Z"),
    },
    snapshots: [
      {
        snapshotDate: new Date("2026-01-01T00:00:00.000Z"),
        remainingPoints: 10,
        completedCards: 0,
        totalCards: 10,
      },
      {
        snapshotDate: new Date("2026-01-02T00:00:00.000Z"),
        remainingPoints: 8,
        completedCards: 2,
        totalCards: 10,
      },
    ],
    current: { total: 10, completed: 4 },
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<ReportsServiceRepository> = {},
): ReportsServiceRepository {
  return {
    findProject: vi.fn(async () => ({ id: projectId, name: "Project", archivedAt: null })),
    summary: vi.fn(async () => ({
      totals: { cards: 4, completed: 2, overdue: 1, unassigned: 1 },
      byList: [],
      byType: [{ type: "task" as const, count: 4 }],
      byAssignee: [],
    })),
    workload: vi.fn(async () => ({ members: [], unassigned: 1 })),
    burndown: vi.fn(async () => burndownRecord()),
    throughput: vi.fn(async () => [
      {
        sprintId,
        name: "Sprint 1",
        startDate: null,
        endDate: null,
        completedCards: 3,
        totalCards: 4,
      },
    ]),
    listActiveSprints: vi.fn(async () => [
      { id: sprintId, organizationId: tenant.organizationId, timezone: "Asia/Jakarta" },
    ]),
    snapshotSprint: vi.fn(async () => ({
      snapshotDate: new Date("2026-01-02T00:00:00.000Z"),
      remainingPoints: 6,
      completedCards: 4,
      totalCards: 10,
    })),
    ...overrides,
  };
}

function setup(repository = createRepository()) {
  const authorizer = createAuthorizer();
  const service = createReportsService({
    repository,
    authorizer,
    now: () => now,
    cacheTtlMs: 60_000,
  });

  return { service, repository, authorizer };
}

describe("reports service", () => {
  it("returns summary with normalized range and caches repeated reads", async () => {
    const { service, repository, authorizer } = setup();

    const first = await service.summary(context(), projectId, {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    const second = await service.summary(context(), projectId, {
      from: "2026-01-01",
      to: "2026-01-31",
    });

    expect(first).toMatchObject({
      projectId,
      range: { from: "2026-01-01", to: "2026-01-31" },
      totals: { cards: 4 },
    });
    expect(second).toEqual(first);
    expect(repository.summary).toHaveBeenCalledTimes(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context(), projectId, "content:read");
  });

  it("returns workload and invalidates the cache per project", async () => {
    const { service, repository } = setup();

    await service.workload(context("viewer"), projectId, {});
    await service.workload(context("viewer"), projectId, {});
    service.invalidateProject(projectId);
    await service.workload(context("viewer"), projectId, {});

    expect(repository.workload).toHaveBeenCalledTimes(2);
  });

  it("returns 404 when the project is missing or foreign", async () => {
    const { service } = setup(createRepository({ findProject: vi.fn(async () => null) }));

    await expect(service.summary(context(), projectId, {})).rejects.toMatchObject({
      status: 404,
    });
  });

  it("builds burndown points using snapshots, current data, and projections", async () => {
    const { service } = setup();

    const result = await service.burndown(context(), projectId, { sprintId });

    expect(result.points).toHaveLength(5);
    expect(result.points[0]).toMatchObject({ date: "2026-01-01", remaining: 10, projected: false });
    expect(result.points[1]).toMatchObject({ date: "2026-01-02", remaining: 8, projected: false });
    expect(result.points[2]).toMatchObject({ date: "2026-01-03", remaining: 6, projected: true });
    expect(result.points[4]).toMatchObject({ date: "2026-01-05", projected: true });
  });

  it("falls back to the snapshot date and today when sprint dates are missing", async () => {
    const record = burndownRecord({
      sprint: {
        id: sprintId,
        projectId,
        name: "Sprint",
        status: "completed",
        startDate: null,
        endDate: null,
      },
      snapshots: [],
    });
    const { service } = setup(createRepository({ burndown: vi.fn(async () => record) }));

    const result = await service.burndown(context(), projectId, { sprintId });

    expect(result.points).toEqual([
      expect.objectContaining({ date: "2026-01-03", remaining: 6, projected: true }),
    ]);
  });

  it("rejects a sprint that belongs to another project", async () => {
    const record = burndownRecord();
    const { service } = setup(
      createRepository({
        burndown: vi.fn(async () => ({
          ...record,
          sprint: { ...record.sprint, projectId: otherProjectId },
        })),
      }),
    );

    await expect(service.burndown(context(), projectId, { sprintId })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("records snapshots using each organization's local day", async () => {
    const repository = createRepository({
      snapshotSprint: vi.fn(async (_tenant, _sprintId, day) =>
        day === "2026-01-02"
          ? {
              snapshotDate: new Date("2026-01-02T00:00:00.000Z"),
              remainingPoints: 6,
              completedCards: 4,
              totalCards: 10,
            }
          : null,
      ),
    });
    const { service } = setup(repository);

    const count = await service.recordDailySnapshots(new Date("2026-01-01T18:00:00.000Z"));

    expect(count).toBe(1);
    expect(repository.snapshotSprint).toHaveBeenCalledWith(tenant, sprintId, "2026-01-02");
  });

  it("records a single sprint snapshot on demand", async () => {
    const { service, repository } = setup();

    await expect(service.snapshotSprint(tenant.organizationId, sprintId)).resolves.toBe(true);
    expect(repository.snapshotSprint).toHaveBeenCalledWith(tenant, sprintId, "2026-01-03");
  });

  it("returns throughput and handles empty sprint history", async () => {
    const { service, repository } = setup();

    const result = await service.throughput(context(), projectId);

    expect(result.sprints).toHaveLength(1);
    expect(repository.throughput).toHaveBeenCalledWith(tenant, projectId);
  });
});
