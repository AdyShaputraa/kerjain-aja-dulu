"use client";

import { useTranslations } from "next-intl";

import type { WorkspaceProject, WorkspaceSprint } from "@/lib/api/workspace";

function ProjectFilter({
  projects,
  value,
  onChange,
}: {
  projects: WorkspaceProject[];
  value: string;
  onChange: (projectId: string) => void;
}) {
  const t = useTranslations("Reports");

  return (
    <div className="space-y-1">
      <label htmlFor="report-project" className="text-sm font-medium">
        {t("filters.project")}
      </label>
      <select
        id="report-project"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-md border border-input bg-card px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
      >
        <option value="">{t("filters.selectProject")}</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function SprintFilter({
  sprints,
  value,
  onChange,
}: {
  sprints: WorkspaceSprint[];
  value: string;
  onChange: (sprintId: string) => void;
}) {
  const t = useTranslations("Reports");

  return (
    <div className="space-y-1">
      <label htmlFor="report-sprint" className="text-sm font-medium">
        {t("filters.sprint")}
      </label>
      <select
        id="report-sprint"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-md border border-input bg-card px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
      >
        <option value="">{t("filters.allSprints")}</option>
        {sprints.map((sprint) => (
          <option key={sprint.id} value={sprint.id}>
            {sprint.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export { ProjectFilter, SprintFilter };
