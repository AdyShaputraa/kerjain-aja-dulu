import { authenticatedRequest } from "@/lib/api/workspace";

export interface ReportRange {
  from?: string | null;
  to?: string | null;
}

export interface ReportSummary {
  projectId: string;
  range: { from: string | null; to: string | null };
  totals: { cards: number; completed: number; overdue: number; unassigned: number };
  byList: { listId: string; name: string; boardId: string; count: number; completed: number }[];
  byType: { type: "task" | "bug" | "story"; count: number }[];
  byAssignee: {
    userId: string;
    name: string | null;
    email: string;
    count: number;
    completed: number;
  }[];
}

export interface ReportWorkload {
  projectId: string;
  range: { from: string | null; to: string | null };
  members: {
    userId: string;
    name: string | null;
    email: string;
    assigned: number;
    completed: number;
    overdue: number;
    byType: { task: number; bug: number; story: number };
  }[];
  unassigned: number;
}

export interface BurndownPoint {
  date: string;
  remaining: number;
  completed: number;
  total: number;
  projected: boolean;
}

export interface Burndown {
  projectId: string;
  sprint: {
    id: string;
    name: string;
    status: "planned" | "active" | "completed";
    startDate: string | null;
    endDate: string | null;
  };
  points: BurndownPoint[];
}

export interface ThroughputSprint {
  sprintId: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  completedCards: number;
  totalCards: number;
}

export interface Throughput {
  projectId: string;
  sprints: ThroughputSprint[];
}

function rangeQuery(range: ReportRange): string {
  const params = new URLSearchParams();

  if (range.from) {
    params.set("from", range.from);
  }

  if (range.to) {
    params.set("to", range.to);
  }

  const query = params.toString();

  return query ? `?${query}` : "";
}

export function fetchReportSummary(
  organizationId: string,
  projectId: string,
  range: ReportRange,
): Promise<ReportSummary> {
  return authenticatedRequest<{ summary: ReportSummary }>(
    organizationId,
    `/api/v1/projects/${projectId}/reports/summary${rangeQuery(range)}`,
  ).then((response) => response.summary);
}

export function fetchReportWorkload(
  organizationId: string,
  projectId: string,
  range: ReportRange,
): Promise<ReportWorkload> {
  return authenticatedRequest<{ workload: ReportWorkload }>(
    organizationId,
    `/api/v1/projects/${projectId}/reports/workload${rangeQuery(range)}`,
  ).then((response) => response.workload);
}

export function fetchBurndown(
  organizationId: string,
  projectId: string,
  sprintId: string,
): Promise<Burndown> {
  return authenticatedRequest<{ burndown: Burndown }>(
    organizationId,
    `/api/v1/projects/${projectId}/reports/burndown?sprintId=${encodeURIComponent(sprintId)}`,
  ).then((response) => response.burndown);
}

export function fetchThroughput(organizationId: string, projectId: string): Promise<Throughput> {
  return authenticatedRequest<{ throughput: Throughput }>(
    organizationId,
    `/api/v1/projects/${projectId}/reports/throughput`,
  ).then((response) => response.throughput);
}

export const reportKeys = {
  summary: (projectId: string, from: string | null, to: string | null) =>
    ["reports", "summary", projectId, from, to] as const,
  workload: (projectId: string, from: string | null, to: string | null) =>
    ["reports", "workload", projectId, from, to] as const,
  burndown: (projectId: string, sprintId: string) =>
    ["reports", "burndown", projectId, sprintId] as const,
  throughput: (projectId: string) => ["reports", "throughput", projectId] as const,
};
