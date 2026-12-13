"use client";

import { BarChart3 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import {
  useBurndown,
  useReportSummary,
  useReportWorkload,
  useThroughput,
} from "@/lib/reports/use-reports";
import { useSprints } from "@/lib/sprints/use-sprints";
import { useProjects } from "@/lib/workspace/use-workspace";

import { BurndownLineChart } from "./burndown-line-chart";
import { MetricsTable } from "./metrics-table";
import { ProjectFilter, SprintFilter } from "./report-filters";
import { ReportSummaryCards } from "./report-summary-cards";
import { ThroughputBarChart } from "./throughput-bar-chart";
import { WorkloadBarChart } from "./workload-bar-chart";

function ReportsView() {
  const t = useTranslations("Reports");
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get("project") ?? "";
  const sprintId = searchParams.get("sprint") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const projects = useProjects(false);
  const sprints = useSprints(projectId);
  const range = { from: from || null, to: to || null };
  const summary = useReportSummary(projectId, range);
  const workload = useReportWorkload(projectId, range);
  const throughput = useThroughput(projectId);
  const activeSprint =
    sprints.sprints.find((sprint) => sprint.status === "active") ?? sprints.sprints[0];
  const effectiveSprintId = sprintId || activeSprint?.id || "";
  const burndown = useBurndown(projectId, effectiveSprintId || null);

  useEffect(() => {
    if (!projectId && projects.projects.length > 0) {
      const params = new URLSearchParams(searchParams.toString());

      params.set("project", projects.projects[0]?.id ?? "");
      router.replace(`/reports?${params.toString()}`);
    }
  }, [projectId, projects.projects, router, searchParams]);

  function updateParams(updates: Record<string, string>): void {
    const params = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(updates)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }

    if (updates["project"] !== undefined && updates["project"] !== projectId) {
      params.delete("sprint");
    }

    router.replace(`/reports?${params.toString()}`);
  }

  const isLoading =
    projects.isLoading ||
    (Boolean(projectId) && (summary.isLoading || workload.isLoading || throughput.isLoading));
  const isError = projects.isError || summary.isError || workload.isError || throughput.isError;

  function retry(): void {
    void projects.refetch();
    void summary.refetch();
    void workload.refetch();
    void throughput.refetch();

    if (effectiveSprintId) {
      void burndown.refetch();
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
      </header>

      <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <ProjectFilter
          projects={projects.projects}
          value={projectId}
          onChange={(value) => updateParams({ project: value })}
        />
        <SprintFilter
          sprints={sprints.sprints}
          value={sprintId}
          onChange={(value) => updateParams({ sprint: value })}
        />
        <div className="space-y-1">
          <label htmlFor="report-from" className="text-sm font-medium">
            {t("filters.from")}
          </label>
          <input
            id="report-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => updateParams({ from: event.target.value })}
            className="h-11 w-full rounded-md border border-input bg-card px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="report-to" className="text-sm font-medium">
            {t("filters.to")}
          </label>
          <input
            id="report-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => updateParams({ to: event.target.value })}
            className="h-11 w-full rounded-md border border-input bg-card px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          />
        </div>
      </div>

      {isLoading ? <LoadingState label={t("loading")} rows={6} /> : null}

      {!isLoading && isError ? (
        <ErrorState
          title={t("errorTitle")}
          description={t("errorDescription")}
          retryLabel={t("retry")}
          onRetry={retry}
        />
      ) : null}

      {!isLoading && !isError && projects.projects.length === 0 ? (
        <EmptyState
          title={t("noProjectsTitle")}
          description={t("noProjectsDescription")}
          action={
            <Button variant="outline" onClick={() => router.push("/projects")}>
              {t("openProjects")}
            </Button>
          }
        />
      ) : null}

      {!isLoading && !isError && projectId && summary.summary ? (
        summary.summary.totals.cards === 0 && (throughput.throughput?.sprints.length ?? 0) === 0 ? (
          <EmptyState
            icon={BarChart3}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              <Button variant="outline" onClick={() => router.push(`/projects/${projectId}`)}>
                {t("openProject")}
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            <ReportSummaryCards summary={summary.summary} />
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-4">
                <WorkloadBarChart
                  workload={
                    workload.workload ?? {
                      ...summary.summary,
                      members: [],
                      unassigned: summary.summary.totals.unassigned,
                    }
                  }
                />
                <ThroughputBarChart
                  throughput={throughput.throughput ?? { projectId, sprints: [] }}
                />
              </div>
              <BurndownLineChart points={burndown.burndown?.points ?? []} />
            </div>
            <MetricsTable summary={summary.summary} />
          </div>
        )
      ) : null}
    </div>
  );
}

export { ReportsView };
