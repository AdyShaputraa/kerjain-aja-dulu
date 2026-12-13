import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BurndownLineChart } from "@/components/workspace/reports/burndown-line-chart";
import { MetricsTable } from "@/components/workspace/reports/metrics-table";
import { ReportSummaryCards } from "@/components/workspace/reports/report-summary-cards";
import { ThroughputBarChart } from "@/components/workspace/reports/throughput-bar-chart";
import { WorkloadBarChart } from "@/components/workspace/reports/workload-bar-chart";

import type { BurndownPoint, ReportSummary, ReportWorkload, Throughput } from "@/lib/api/reports";

import { renderWithIntl } from "./test-utils";

const summary: ReportSummary = {
  projectId: "project-1",
  range: { from: null, to: null },
  totals: { cards: 12, completed: 5, overdue: 2, unassigned: 3 },
  byList: [
    { listId: "list-1", name: "Todo", boardId: "board-1", count: 8, completed: 2 },
    { listId: "list-2", name: "Done", boardId: "board-1", count: 4, completed: 3 },
  ],
  byType: [
    { type: "task", count: 8 },
    { type: "bug", count: 3 },
    { type: "story", count: 1 },
  ],
  byAssignee: [{ userId: "user-1", name: "Ani", email: "ani@example.com", count: 9, completed: 4 }],
};

const workload: ReportWorkload = {
  projectId: "project-1",
  range: { from: null, to: null },
  members: [
    {
      userId: "user-1",
      name: "Ani",
      email: "ani@example.com",
      assigned: 9,
      completed: 4,
      overdue: 2,
      byType: { task: 6, bug: 2, story: 1 },
    },
  ],
  unassigned: 3,
};

const points: BurndownPoint[] = [
  { date: "2026-01-01", remaining: 12, completed: 0, total: 12, projected: false },
  { date: "2026-01-02", remaining: 9, completed: 3, total: 12, projected: false },
  { date: "2026-01-03", remaining: 7, completed: 5, total: 12, projected: true },
];

const throughput: Throughput = {
  projectId: "project-1",
  sprints: [
    {
      sprintId: "sprint-1",
      name: "Sprint 1",
      startDate: null,
      endDate: null,
      completedCards: 5,
      totalCards: 8,
    },
  ],
};

describe("reports components", () => {
  it("renders summary cards and a table alternative", () => {
    renderWithIntl(<ReportSummaryCards summary={summary} />);

    expect(screen.getByText("Card")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Selesai")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("renders workload bars with an accessible data table", () => {
    renderWithIntl(<WorkloadBarChart workload={workload} />);

    expect(screen.getByRole("img", { name: /Ani punya 9 card/ })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Beban kerja per anggota" })).toBeInTheDocument();
    expect(screen.getByText(/3 card tanpa assignee/)).toBeInTheDocument();
  });

  it("renders burndown and throughput tables", () => {
    renderWithIntl(<BurndownLineChart points={points} />);

    expect(screen.getByRole("img", { name: /Burndown dari/ })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Data burndown" })).toBeInTheDocument();

    renderWithIntl(<ThroughputBarChart throughput={throughput} />);
    expect(screen.getByRole("table", { name: "Throughput per sprint" })).toBeInTheDocument();
    expect(screen.getAllByText("Sprint 1").length).toBeGreaterThan(0);
  });

  it("renders metrics tables for lists and assignees", () => {
    renderWithIntl(<MetricsTable summary={summary} />);

    expect(screen.getByRole("heading", { name: "Card per list" })).toBeInTheDocument();
    expect(screen.getByText("Todo")).toBeInTheDocument();
    expect(screen.getByText("Ani")).toBeInTheDocument();
  });
});
