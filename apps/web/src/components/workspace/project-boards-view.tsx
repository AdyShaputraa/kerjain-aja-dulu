"use client";

import {
  Archive,
  CalendarDays,
  CalendarRange,
  List,
  LogIn,
  Plus,
  Settings,
  SlidersHorizontal,
  BarChart3,
  Workflow,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { useProjectBoards, useWorkspaceMutations } from "@/lib/workspace/use-workspace";

import { BoardGrid } from "./board-grid";
import { Breadcrumbs } from "./breadcrumbs";
import { CreateBoardDialog } from "./create-board-dialog";
import { FavoriteToggle } from "./favorite-toggle";
import { workspaceErrorMessage } from "./workspace-errors";

import type { WorkspaceBoard } from "@/lib/api/workspace";

function ProjectBoardsView({ projectId }: { projectId: string }) {
  const t = useTranslations("ProjectBoards");
  const [archived, setArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const { membership, project, boards, isLoading, isError, error, refetch } = useProjectBoards(
    projectId,
    archived,
  );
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

    if (error instanceof ApiError && error.status === 404) {
      return (
        <div className="mx-auto w-full max-w-3xl">
          <EmptyState
            title={t("notFoundTitle")}
            description={t("notFoundDescription")}
            action={
              <Button asChild variant="outline">
                <Link href="/projects">{t("backToProjects")}</Link>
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

  if (!project) {
    return null;
  }

  const currentProject = project;

  function announce(message: string): void {
    setAnnouncement(message);
    toast.success(message);
  }

  async function handleFavoriteBoard(board: WorkspaceBoard): Promise<void> {
    try {
      await mutations.favoriteBoard.mutateAsync({
        boardId: board.id,
        favorite: !board.isFavorite,
      });
      announce(t(board.isFavorite ? "unfavoritedMessage" : "favoritedMessage"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  async function handleFavoriteProject(): Promise<void> {
    try {
      await mutations.favoriteProject.mutateAsync({
        projectId: currentProject.id,
        favorite: !currentProject.isFavorite,
      });
      announce(
        t(currentProject.isFavorite ? "projectUnfavoritedMessage" : "projectFavoritedMessage"),
      );
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  const favoritePendingId =
    mutations.favoriteBoard.isPending && mutations.favoriteBoard.variables
      ? mutations.favoriteBoard.variables.boardId
      : null;
  const projectFavoriteLabel = project.isFavorite
    ? t("unfavoriteProject", { name: project.name })
    : t("favoriteProject", { name: project.name });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Breadcrumbs
        label={t("breadcrumbsLabel")}
        items={[
          { label: t("dashboard"), href: "/dashboard" },
          { label: t("projects"), href: "/projects" },
          { label: project.name },
        ]}
      />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground">
            {project.key}
          </p>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{project.name}</h1>
            <FavoriteToggle
              favorite={project.isFavorite}
              label={projectFavoriteLabel}
              pending={mutations.favoriteProject.isPending}
              onToggle={() => void handleFavoriteProject()}
            />
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {project.description ?? t("noProjectDescription")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}/views/list`}>
              <List aria-hidden="true" />
              {t("listView")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}/views/calendar`}>
              <CalendarDays aria-hidden="true" />
              {t("calendarView")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}/sprints`}>
              <CalendarRange aria-hidden="true" />
              {t("sprints")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}/automation`}>
              <Workflow aria-hidden="true" />
              {t("automation")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/reports?project=${project.id}`}>
              <BarChart3 aria-hidden="true" />
              {t("reports")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}/custom-fields`}>
              <SlidersHorizontal aria-hidden="true" />
              {t("customFields")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}/settings`}>
              <Settings aria-hidden="true" />
              {t("settings")}
            </Link>
          </Button>
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" />
            {t("create")}
          </Button>
        </div>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {project.archivedAt !== null ? (
        <p className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <Archive className="size-4" aria-hidden="true" />
          {t("projectArchivedNotice")}
        </p>
      ) : null}

      <section aria-labelledby="boards-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="boards-heading" className="text-lg font-semibold tracking-tight">
            {t("boardsHeading")}
          </h2>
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
        </div>

        {boards.length === 0 ? (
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
          <BoardGrid
            boards={boards}
            favoritePendingId={favoritePendingId}
            onToggleFavorite={(board) => void handleFavoriteBoard(board)}
          />
        )}
      </section>

      <CreateBoardDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={(input) =>
          mutations.createBoard.mutateAsync({ projectId: project.id, values: input })
        }
        onCreated={(board) => announce(t("createdMessage", { name: board.name }))}
      />
    </div>
  );
}

export { ProjectBoardsView };
