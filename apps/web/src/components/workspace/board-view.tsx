"use client";

import { CalendarDays, LayoutDashboard, List, LogIn, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { PresenceAvatars } from "@/components/realtime/presence-avatars";
import { RealtimeStatusBanner } from "@/components/realtime/realtime-status-banner";
import { Button } from "@/components/ui/button";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { useBoardLabels } from "@/lib/board/use-card-details";
import { useBoardMutations, useBoardSnapshot } from "@/lib/board/use-board";
import { useProjectCustomFields } from "@/lib/custom-fields/use-custom-fields";
import { filtersToSearchParams as viewFiltersToSearchParams } from "@/lib/views/filters";
import {
  filtersToSearchParams,
  EMPTY_BOARD_FILTERS,
  hasActiveBoardFilters,
  type BoardSnapshotFilters,
} from "@/lib/board/filters";
import { useBoardRealtime } from "@/lib/realtime/use-board-realtime";
import {
  BOARD_BACKGROUND_CLASSES,
  useBoard,
  useProject,
  useProjectAccess,
  useWorkspaceMutations,
} from "@/lib/workspace/use-workspace";

import { AddListForm } from "./board/add-list-form";
import { BoardFilterBar } from "./board/board-filter-bar";
import { BoardCanvas } from "./board/board-canvas";
import { BoardSkeleton } from "./board/board-skeleton";
import { Breadcrumbs } from "./breadcrumbs";
import { FavoriteToggle } from "./favorite-toggle";
import { workspaceErrorMessage } from "./workspace-errors";

function BoardView({
  boardId,
  initialFilters = EMPTY_BOARD_FILTERS,
}: {
  boardId: string;
  initialFilters?: BoardSnapshotFilters;
}) {
  const t = useTranslations("BoardPage");
  const tFilters = useTranslations("BoardFilters");
  const router = useRouter();
  const pathname = usePathname();
  const filters = initialFilters;
  const filtered = hasActiveBoardFilters(filters);
  const { membership, session, board, isLoading, isError, error, refetch } = useBoard(boardId);
  const projectQuery = useProject(board?.projectId ?? "");
  const accessQuery = useProjectAccess(board?.projectId ?? "");
  const snapshotQuery = useBoardSnapshot(boardId, filters);
  const labelsQuery = useBoardLabels(membership?.organizationId, boardId);
  const customFieldsQuery = useProjectCustomFields(board?.projectId ?? "");
  const mutations = useWorkspaceMutations(membership?.organizationId);
  const boardMutations = useBoardMutations(membership?.organizationId, boardId, filters);
  const realtime = useBoardRealtime({
    boardId,
    organizationId: membership?.organizationId,
    enabled: Boolean(membership?.organizationId),
  });
  const [announcement, setAnnouncement] = useState("");

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={4} />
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

  if (!board) {
    return null;
  }

  const currentBoard = board;
  const project = projectQuery.project;
  const self = accessQuery.members.find((member) => member.userId === accessQuery.session?.user.id);
  const canEdit = (self?.effectiveRole ?? accessQuery.membership?.role ?? "viewer") !== "viewer";
  const snapshot = snapshotQuery.snapshot;
  const viewQuery = viewFiltersToSearchParams(filters).toString();
  const viewSuffix = viewQuery ? `?${viewQuery}` : "";

  function updateFilters(next: BoardSnapshotFilters): void {
    const query = filtersToSearchParams(next).toString();

    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }

  async function handleFavorite(): Promise<void> {
    try {
      await mutations.favoriteBoard.mutateAsync({
        boardId: currentBoard.id,
        favorite: !currentBoard.isFavorite,
      });
      const message = t(currentBoard.isFavorite ? "unfavoritedMessage" : "favoritedMessage");

      setAnnouncement(message);
      toast.success(message);
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  const favoriteLabel = board.isFavorite
    ? t("unfavorite", { name: board.name })
    : t("favorite", { name: board.name });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Breadcrumbs
        label={t("breadcrumbsLabel")}
        items={[
          { label: t("dashboard"), href: "/dashboard" },
          { label: t("projects"), href: "/projects" },
          ...(project ? [{ label: project.name, href: `/projects/${project.id}` }] : []),
          { label: board.name },
        ]}
      />

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <header
        className={`rounded-xl px-6 py-8 text-white shadow-soft ${BOARD_BACKGROUND_CLASSES[board.backgroundPreset]}`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-1 text-xs font-semibold tracking-wide">
              <LayoutDashboard className="size-3.5" aria-hidden="true" />
              {t("boardLabel")}
            </span>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{board.name}</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-white/80">
              {board.description ?? t("noDescription")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PresenceAvatars users={realtime.presence} currentUserId={session?.user.id} />
            <FavoriteToggle
              favorite={board.isFavorite}
              label={favoriteLabel}
              pending={mutations.favoriteBoard.isPending}
              onToggle={() => void handleFavorite()}
              className="text-white hover:bg-white/15 hover:text-white"
            />
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/15 hover:text-white"
            >
              <Link href={`/projects/${board.projectId}/views/list${viewSuffix}`}>
                <List aria-hidden="true" />
                {t("listView")}
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/15 hover:text-white"
            >
              <Link href={`/projects/${board.projectId}/views/calendar${viewSuffix}`}>
                <CalendarDays aria-hidden="true" />
                {t("calendarView")}
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/15 hover:text-white"
            >
              <Link href={`/boards/${board.id}/settings`}>
                <Settings aria-hidden="true" />
                {t("settings")}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <RealtimeStatusBanner state={realtime.state} onRetry={realtime.retry} />

      <BoardFilterBar
        filters={filters}
        members={accessQuery.members}
        labels={labelsQuery.labels}
        customFields={customFieldsQuery.customFields}
        isFiltering={snapshotQuery.isFetching && !snapshotQuery.isLoading}
        onChange={updateFilters}
        onClear={() => router.replace(pathname, { scroll: false })}
      />

      {snapshotQuery.isLoading ? (
        <BoardSkeleton label={t("canvasLoading")} />
      ) : snapshotQuery.isError ? (
        <ErrorState
          title={t("canvasErrorTitle")}
          description={t("canvasErrorDescription")}
          retryLabel={t("retry")}
          onRetry={() => void snapshotQuery.refetch()}
        />
      ) : snapshot && filtered && snapshot.cards.length === 0 ? (
        <EmptyState
          icon={LayoutDashboard}
          title={tFilters("emptyTitle")}
          description={tFilters("emptyDescription")}
          action={
            <Button variant="outline" onClick={() => router.replace(pathname, { scroll: false })}>
              {tFilters("clearAll")}
            </Button>
          }
        />
      ) : snapshot && snapshot.lists.length > 0 ? (
        <BoardCanvas
          snapshot={snapshot}
          canEdit={canEdit}
          mutations={boardMutations}
          members={accessQuery.members}
        />
      ) : (
        <EmptyState
          icon={LayoutDashboard}
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={
            canEdit ? (
              <AddListForm
                onCreate={async (name) => {
                  await boardMutations.createList.mutateAsync({ name });
                  toast.success(t("listCreated", { name }));
                }}
              />
            ) : undefined
          }
        />
      )}
    </div>
  );
}

export { BoardView };
