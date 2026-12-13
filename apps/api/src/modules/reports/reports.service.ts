import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { BurndownQuery, ReportRangeQuery } from "../../lib/contracts/reports.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  BurndownRecord,
  ReportProjectRecord,
  ReportSummaryRecord,
  ReportWorkloadRecord,
  ReportsServiceRepository,
  ThroughputSprintRecord,
} from "./reports.repository.js";

export interface ReportSummaryResult extends ReportSummaryRecord {
  projectId: string;
  range: { from: string | null; to: string | null };
}

export interface ReportWorkloadResult extends ReportWorkloadRecord {
  projectId: string;
  range: { from: string | null; to: string | null };
}

export interface BurndownPoint {
  date: string;
  remaining: number;
  completed: number;
  total: number;
  projected: boolean;
}

export interface BurndownResult {
  projectId: string;
  sprint: {
    id: string;
    name: string;
    status: BurndownRecord["sprint"]["status"];
    startDate: string | null;
    endDate: string | null;
  };
  points: BurndownPoint[];
}

export interface ThroughputResult {
  projectId: string;
  sprints: ThroughputSprintRecord[];
}

export interface ReportsServiceDeps {
  repository: ReportsServiceRepository;
  authorizer: ProjectAuthorizer;
  now?: () => Date;
  cacheTtlMs?: number;
}

export interface ReportsService {
  summary(
    context: AuthContext,
    projectId: string,
    query: ReportRangeQuery,
  ): Promise<ReportSummaryResult>;
  workload(
    context: AuthContext,
    projectId: string,
    query: ReportRangeQuery,
  ): Promise<ReportWorkloadResult>;
  burndown(context: AuthContext, projectId: string, query: BurndownQuery): Promise<BurndownResult>;
  throughput(context: AuthContext, projectId: string): Promise<ThroughputResult>;
  recordDailySnapshots(now?: Date): Promise<number>;
  snapshotSprint(organizationId: string, sprintId: string, at?: Date): Promise<boolean>;
  invalidateProject(projectId: string): void;
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function normalizeRange(query: ReportRangeQuery): { from: string | null; to: string | null } {
  return { from: query.from ?? null, to: query.to ?? null };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

const MAX_BURNDOWN_DAYS = 370;

/**
 * Records one snapshot per active sprint per organisation-local day. The
 * scheduler runs this daily, and sprint start/complete call it directly so a
 * freshly started sprint already has a baseline point.
 */
export function createReportsService(deps: ReportsServiceDeps): ReportsService {
  const now = deps.now ?? (() => new Date());
  const cacheTtlMs = deps.cacheTtlMs ?? 15_000;
  const cache = new Map<string, { value: unknown; expiresAt: number }>();

  async function loadProject(
    context: AuthContext,
    projectId: string,
  ): Promise<ReportProjectRecord> {
    return requireTenantResource(await deps.repository.findProject(context.tenant, projectId));
  }

  async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const entry = cache.get(key);

    if (entry && entry.expiresAt > now().getTime()) {
      return entry.value as T;
    }

    const value = await load();

    cache.set(key, { value, expiresAt: now().getTime() + cacheTtlMs });

    return value;
  }

  function pointsFor(record: BurndownRecord, at: Date): BurndownPoint[] {
    const snapshotByDay = new Map(
      record.snapshots.map((snapshot) => [dayKey(snapshot.snapshotDate), snapshot]),
    );
    const today = dayKey(at);
    const firstSnapshot = record.snapshots[0];
    const startKey = record.sprint.startDate
      ? dayKey(record.sprint.startDate)
      : firstSnapshot
        ? dayKey(firstSnapshot.snapshotDate)
        : today;
    const endKey = record.sprint.endDate ? dayKey(record.sprint.endDate) : today;
    const start = new Date(`${startKey}T00:00:00.000Z`);
    const end = new Date(`${endKey < startKey ? startKey : endKey}T00:00:00.000Z`);
    const points: BurndownPoint[] = [];
    let last = {
      remaining: record.current.total - record.current.completed,
      completed: record.current.completed,
      total: record.current.total,
    };
    let cursor = start;

    for (
      let index = 0;
      index < MAX_BURNDOWN_DAYS && cursor.getTime() <= end.getTime();
      index += 1
    ) {
      const key = dayKey(cursor);
      const snapshot = snapshotByDay.get(key);

      if (snapshot) {
        last = {
          remaining: snapshot.remainingPoints,
          completed: snapshot.completedCards,
          total: snapshot.totalCards,
        };
      } else if (key === today) {
        last = {
          remaining: Math.max(record.current.total - record.current.completed, 0),
          completed: record.current.completed,
          total: record.current.total,
        };
      }

      points.push({
        date: key,
        remaining: Math.max(last.remaining, 0),
        completed: last.completed,
        total: last.total,
        projected: snapshot === undefined,
      });
      cursor = addDays(cursor, 1);
    }

    if (points.length === 0) {
      points.push({
        date: today,
        remaining: Math.max(record.current.total - record.current.completed, 0),
        completed: record.current.completed,
        total: record.current.total,
        projected: true,
      });
    }

    return points;
  }

  return {
    async summary(context, projectId, query) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "content:read");

      const range = normalizeRange(query);

      return cached(`project:${projectId}:summary:${range.from}:${range.to}`, async () => {
        const summary = await deps.repository.summary(context.tenant, projectId, range, now());

        return { projectId, range, ...summary };
      });
    },

    async workload(context, projectId, query) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "content:read");

      const range = normalizeRange(query);

      return cached(`project:${projectId}:workload:${range.from}:${range.to}`, async () => {
        const workload = await deps.repository.workload(context.tenant, projectId, range, now());

        return { projectId, range, ...workload };
      });
    },

    async burndown(context, projectId, query) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "content:read");

      return cached(`project:${projectId}:burndown:${query.sprintId}`, async () => {
        const record = requireTenantResource(
          await deps.repository.burndown(context.tenant, query.sprintId),
        );

        if (record.sprint.projectId !== project.id) {
          throw new AppError(404, "Not Found", "The requested resource was not found.");
        }

        return {
          projectId,
          sprint: {
            id: record.sprint.id,
            name: record.sprint.name,
            status: record.sprint.status,
            startDate: record.sprint.startDate?.toISOString() ?? null,
            endDate: record.sprint.endDate?.toISOString() ?? null,
          },
          points: pointsFor(record, now()),
        };
      });
    },

    async throughput(context, projectId) {
      const project = await loadProject(context, projectId);

      await deps.authorizer.authorize(context, project.id, "content:read");

      return cached(`project:${projectId}:throughput`, async () => ({
        projectId,
        sprints: await deps.repository.throughput(context.tenant, projectId),
      }));
    },

    async recordDailySnapshots(at = now()) {
      const sprints = await deps.repository.listActiveSprints();
      let recorded = 0;

      for (const sprint of sprints) {
        const localDay = new Intl.DateTimeFormat("en-CA", {
          timeZone: sprint.timezone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(at);
        const tenant: TenantContext = Object.freeze({ organizationId: sprint.organizationId });
        const snapshot = await deps.repository.snapshotSprint(tenant, sprint.id, localDay);

        if (snapshot !== null) {
          recorded += 1;
        }
      }

      for (const key of cache.keys()) {
        if (key.includes(":burndown:")) {
          cache.delete(key);
        }
      }

      return recorded;
    },

    async snapshotSprint(organizationId, sprintId, at = now()) {
      const tenant: TenantContext = Object.freeze({ organizationId });
      const day = dayKey(at);
      const snapshot = await deps.repository.snapshotSprint(tenant, sprintId, day);

      for (const key of cache.keys()) {
        if (key.includes(":burndown:")) {
          cache.delete(key);
        }
      }

      return snapshot !== null;
    },

    invalidateProject(projectId) {
      for (const key of cache.keys()) {
        if (key.startsWith(`project:${projectId}:`)) {
          cache.delete(key);
        }
      }
    },
  };
}
