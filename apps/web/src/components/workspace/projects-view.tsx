"use client";

import { LogIn, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { useProjects, useWorkspaceMutations } from "@/lib/workspace/use-workspace";

import { CreateProjectDialog } from "./create-project-dialog";
import { ProjectGrid } from "./project-grid";
import { workspaceErrorMessage } from "./workspace-errors";

import type { WorkspaceProject } from "@/lib/api/workspace";

function ProjectsView() {
  const t = useTranslations("Projects");
  const [archived, setArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const { membership, projects, isLoading, isError, error, refetch } = useProjects(archived);
  const mutations = useWorkspaceMutations(membership?.organizationId);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={5} />
      </div>
    );
  }

  if (isError) {
    const authProblem =
      error instanceof ApiError &&
      (error.status === 401 || error.problem.code === "NO_ACTIVE_MEMBERSHIP");

    if (authProblem) {
      return (
        <div className="mx-auto w-full max-w-3xl">
          <EmptyState
            icon={LogIn}
            title={t("unauthenticatedTitle")}
            description={t("unauthenticatedDescription")}
            action={
              <Button asChild>
                <Link href="/login">{t("signIn")}</Link>
              </Button>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorState
          title={t("errorTitle")}
          description={t("errorDescription")}
          retryLabel={t("retry")}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  function announce(message: string): void {
    setAnnouncement(message);
    toast.success(message);
  }

  async function handleFavorite(project: WorkspaceProject): Promise<void> {
    try {
      await mutations.favoriteProject.mutateAsync({
        projectId: project.id,
        favorite: !project.isFavorite,
      });
      announce(t(project.isFavorite ? "unfavoritedMessage" : "favoritedMessage"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  const favoritePendingId =
    mutations.favoriteProject.isPending && mutations.favoriteProject.variables
      ? mutations.favoriteProject.variables.projectId
      : null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
            {t("eyebrow")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" />
          {t("create")}
        </Button>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div
        role="group"
        aria-label={t("filtersLabel")}
        className="inline-flex rounded-md border border-border bg-muted p-1"
      >
        <Button
          type="button"
          size="sm"
          variant={archived ? "ghost" : "secondary"}
          aria-pressed={!archived}
          onClick={() => setArchived(false)}
        >
          {t("filters.active")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={archived ? "secondary" : "ghost"}
          aria-pressed={archived}
          onClick={() => setArchived(true)}
        >
          {t("filters.archived")}
        </Button>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title={archived ? t("archivedEmptyTitle") : t("emptyTitle")}
          description={archived ? t("archivedEmptyDescription") : t("emptyDescription")}
          action={
            archived ? undefined : (
              <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t("createFirst")}
              </Button>
            )
          }
        />
      ) : (
        <ProjectGrid
          projects={projects}
          favoritePendingId={favoritePendingId}
          onToggleFavorite={(project) => void handleFavorite(project)}
        />
      )}

      <CreateProjectDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={mutations.createProject.mutateAsync}
        onCreated={(project) => announce(t("createdMessage", { name: project.name }))}
      />
    </div>
  );
}

export { ProjectsView };
