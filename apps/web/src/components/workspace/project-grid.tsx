"use client";

import { Archive, FolderKanban } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

import { FavoriteToggle } from "./favorite-toggle";

import type { WorkspaceProject } from "@/lib/api/workspace";

interface ProjectGridProps {
  projects: WorkspaceProject[];
  favoritePendingId?: string | null;
  onToggleFavorite: (project: WorkspaceProject) => void;
}

function ProjectGrid({ projects, favoritePendingId, onToggleFavorite }: ProjectGridProps) {
  const t = useTranslations("Projects");

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => {
        const archived = project.archivedAt !== null;
        const favoriteLabel = project.isFavorite
          ? t("unfavorite", { name: project.name })
          : t("favorite", { name: project.name });

        return (
          <li key={project.id}>
            <article className="flex h-full flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-soft transition-colors hover:border-primary/40">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground">
                  <FolderKanban className="size-3.5" aria-hidden="true" />
                  {project.key}
                </span>
                <FavoriteToggle
                  favorite={project.isFavorite}
                  label={favoriteLabel}
                  pending={favoritePendingId === project.id}
                  onToggle={() => onToggleFavorite(project)}
                />
              </div>

              <div className="min-w-0 space-y-1">
                <h3 className="truncate text-base font-semibold tracking-tight">
                  <Link
                    href={`/projects/${project.id}`}
                    aria-label={t("open", { name: project.name })}
                    className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {project.name}
                  </Link>
                </h3>
                {archived ? (
                  <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    <Archive className="size-3" aria-hidden="true" />
                    {t("archived")}
                  </span>
                ) : null}
                <p className="line-clamp-2 min-h-10 text-sm text-muted-foreground">
                  {project.description ?? t("noDescription")}
                </p>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

export { ProjectGrid };
