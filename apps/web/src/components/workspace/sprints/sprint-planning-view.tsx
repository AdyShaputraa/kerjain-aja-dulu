"use client";

import { ArrowLeft, CalendarRange, History, LogIn, Plus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { ArchiveDialog } from "@/components/workspace/archive-dialog";
import { Breadcrumbs } from "@/components/workspace/breadcrumbs";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { useProjectRealtime } from "@/lib/realtime/use-project-realtime";
import {
  useBacklog,
  useSprintBoard,
  useSprintMutations,
  useSprints,
} from "@/lib/sprints/use-sprints";
import { useProject, useProjectAccess } from "@/lib/workspace/use-workspace";

import { BacklogPanel, moveForBacklog } from "./backlog-panel";
import { CompleteSprintDialog } from "./complete-sprint-dialog";
import { SprintBoard } from "./sprint-board";
import { SprintFormDialog } from "./sprint-form-dialog";
import { SprintHeader } from "./sprint-header";
import { StartSprintDialog } from "./start-sprint-dialog";

import type {
  CompleteSprintInput,
  CreateSprintInput,
  StartSprintInput,
  WorkspaceSprint,
} from "@/lib/api/workspace";

function SprintPlanningView({ projectId }: { projectId: string }) {
  const t = useTranslations("Sprints");
  const format = useFormatter();
  const projectQuery = useProject(projectId);
  const accessQuery = useProjectAccess(projectId);
  const sprints = useSprints(projectId);
  const backlog = useBacklog(projectId);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceSprint | null>(null);
  const [startTarget, setStartTarget] = useState<WorkspaceSprint | null>(null);
  const [completeTarget, setCompleteTarget] = useState<WorkspaceSprint | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceSprint | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const membership = accessQuery.membership;
  const organizationId = membership?.organizationId;
  const mutations = useSprintMutations(organizationId, projectId);
  const activeSprint = sprints.sprints.find((sprint) => sprint.status === "active") ?? null;
  const boardQuery = useSprintBoard(activeSprint?.id ?? null);
  const realtime = useProjectRealtime({
    projectId,
    organizationId,
    enabled: Boolean(organizationId),
  });
  const planned = sprints.sprints.filter((sprint) => sprint.status === "planned");
  const firstPlanned = planned[0];
  const completed = sprints.sprints.filter((sprint) => sprint.status === "completed");
  const openSprints = sprints.sprints.filter((sprint) => sprint.status !== "completed");
  const self = accessQuery.members.find((member) => member.userId === accessQuery.session?.user.id);
  const canEdit = (self?.effectiveRole ?? membership?.role ?? "viewer") !== "viewer";
  const incompleteCount =
    boardQuery.board?.cards.filter((card) => card.completedAt == null).length ??
    activeSprint?.cardCount ??
    0;
  const pendingBacklogCardId = mutations.assignCard.isPending
    ? (mutations.assignCard.variables?.cardId ?? null)
    : mutations.reorder.isPending
      ? (mutations.reorder.variables?.cardId ?? null)
      : null;

  function announce(message: string): void {
    setAnnouncement("");
    window.requestAnimationFrame(() => setAnnouncement(message));
  }

  async function handleCreate(input: CreateSprintInput): Promise<WorkspaceSprint> {
    const sprint = await mutations.createSprint.mutateAsync(input);
    const message = t("createdMessage", { name: sprint.name });

    announce(message);
    toast.success(message);

    return sprint;
  }

  async function handleUpdate(input: CreateSprintInput): Promise<WorkspaceSprint> {
    if (!editing) {
      throw new Error("No sprint selected.");
    }

    const sprint = await mutations.updateSprint.mutateAsync({
      sprintId: editing.id,
      values: input,
    });
    const message = t("updatedMessage", { name: sprint.name });

    announce(message);
    toast.success(message);

    return sprint;
  }

  async function handleStart(input: StartSprintInput): Promise<WorkspaceSprint> {
    if (!startTarget) {
      throw new Error("No sprint selected.");
    }

    const sprint = await mutations.startSprint.mutateAsync({
      sprintId: startTarget.id,
      values: input,
    });
    const message = t("startedMessage", { name: sprint.name });

    announce(message);
    toast.success(message);
    setStartTarget(null);

    return sprint;
  }

  async function handleComplete(input: CompleteSprintInput): Promise<WorkspaceSprint> {
    if (!completeTarget) {
      throw new Error("No sprint selected.");
    }

    const sprint = await mutations.completeSprint.mutateAsync({
      sprintId: completeTarget.id,
      values: input,
    });
    const message = t("completedMessage", { name: sprint.name });

    announce(message);
    toast.success(message);
    setCompleteTarget(null);

    return sprint;
  }

  async function handleDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }

    setDeleteError(null);

    try {
      await mutations.deleteSprint.mutateAsync(deleteTarget.id);
      const message = t("deletedMessage", { name: deleteTarget.name });

      announce(message);
      toast.success(message);
      setDeleteTarget(null);
    } catch (cause) {
      setDeleteError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleAssign(cardId: string, sprintId: string): Promise<void> {
    try {
      await mutations.assignCard.mutateAsync({ cardId, sprintId });
      const message = t("assignedMessage");

      announce(message);
      toast.success(message);
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  async function handleMoveToBacklog(cardId: string): Promise<void> {
    try {
      await mutations.moveToBacklog.mutateAsync(cardId);
      const message = t("movedToBacklogMessage");

      announce(message);
      toast.success(message);
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  async function handleReorder(cardId: string, index: number): Promise<void> {
    const bounds = moveForBacklog(backlog.cards, cardId, index);

    try {
      await mutations.reorder.mutateAsync({ cardId, ...bounds });
      announce(t("reorderedMessage"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, t));
    }
  }

  if (projectQuery.isLoading || sprints.isLoading || backlog.isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={5} />
      </div>
    );
  }

  if (projectQuery.isError || sprints.isError || backlog.isError) {
    const error = projectQuery.error ?? sprints.error ?? backlog.error;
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
          onRetry={() => {
            void projectQuery.refetch();
            void sprints.refetch();
            void backlog.refetch();
          }}
        />
      </div>
    );
  }

  const project = projectQuery.project;

  if (!project) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Breadcrumbs
        label={t("breadcrumbsLabel")}
        items={[
          { label: t("dashboard"), href: "/dashboard" },
          { label: t("projects"), href: "/projects" },
          { label: project.name, href: `/projects/${project.id}` },
          { label: t("heading") },
        ]}
      />

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground">
            <CalendarRange className="size-3.5" aria-hidden="true" />
            {t("sprintLabel", { key: project.key })}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("heading")}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("realtimeState", {
              state: t(`realtimeStates.${realtime.state}`),
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}`}>
              <ArrowLeft aria-hidden="true" />
              {t("backToProject")}
            </Link>
          </Button>
          {canEdit ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t("createSprint")}
            </Button>
          ) : null}
        </div>
      </header>

      <section aria-labelledby="active-sprint-heading" className="space-y-4">
        <h2 id="active-sprint-heading" className="text-lg font-semibold tracking-tight">
          {t("activeSprintHeading")}
        </h2>

        {activeSprint ? (
          <>
            <SprintHeader
              sprint={activeSprint}
              canEdit={canEdit}
              onEdit={() => setEditing(activeSprint)}
              onComplete={() => setCompleteTarget(activeSprint)}
            />

            {boardQuery.isLoading ? (
              <LoadingState label={t("boardLoading")} rows={4} />
            ) : boardQuery.isError ? (
              <ErrorState
                title={t("boardErrorTitle")}
                description={t("boardErrorDescription")}
                retryLabel={t("retry")}
                onRetry={() => void boardQuery.refetch()}
              />
            ) : boardQuery.board ? (
              <SprintBoard
                board={boardQuery.board}
                canEdit={canEdit}
                members={accessQuery.members}
                onMoveToBacklog={(cardId) => void handleMoveToBacklog(cardId)}
              />
            ) : null}
          </>
        ) : (
          <EmptyState
            icon={CalendarRange}
            title={t("noActiveSprintTitle")}
            description={t("noActiveSprintDescription")}
            action={
              canEdit && firstPlanned ? (
                <Button type="button" onClick={() => setStartTarget(firstPlanned)}>
                  {t("startFirstSprint")}
                </Button>
              ) : canEdit ? (
                <Button type="button" onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden="true" />
                  {t("createFirstSprint")}
                </Button>
              ) : undefined
            }
          />
        )}
      </section>

      {planned.length > 0 ? (
        <section aria-labelledby="planned-sprints-heading" className="space-y-3">
          <h2 id="planned-sprints-heading" className="text-lg font-semibold tracking-tight">
            {t("plannedHeading")}
          </h2>
          <ul className="space-y-3">
            {planned.map((sprint) => (
              <li key={sprint.id}>
                <SprintHeader
                  sprint={sprint}
                  canEdit={canEdit}
                  onEdit={() => setEditing(sprint)}
                  onStart={() => setStartTarget(sprint)}
                  onDelete={() => {
                    setDeleteError(null);
                    setDeleteTarget(sprint);
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <BacklogPanel
        cards={backlog.cards}
        sprints={openSprints}
        canEdit={canEdit}
        pendingCardId={pendingBacklogCardId}
        onAssign={(cardId, sprintId) => void handleAssign(cardId, sprintId)}
        onReorder={(cardId, index) => void handleReorder(cardId, index)}
      />

      {completed.length > 0 ? (
        <section aria-labelledby="completed-sprints-heading" className="space-y-2">
          <h2
            id="completed-sprints-heading"
            className="inline-flex items-center gap-1.5 text-lg font-semibold tracking-tight"
          >
            <History className="size-4" aria-hidden="true" />
            {t("completedHeading")}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {completed.map((sprint) => (
              <li
                key={sprint.id}
                className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm font-medium">{sprint.name}</span>
                <span className="text-xs text-muted-foreground">
                  {sprint.endDate
                    ? format.dateTime(new Date(sprint.endDate), {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      })
                    : t("noDates")}{" "}
                  · {t("cardCount", { count: sprint.cardCount })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <SprintFormDialog open={createOpen} onOpenChange={setCreateOpen} onSubmit={handleCreate} />

      <SprintFormDialog
        open={editing !== null}
        sprint={editing}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
        onSubmit={handleUpdate}
      />

      {startTarget ? (
        <StartSprintDialog
          open
          sprint={startTarget}
          onOpenChange={(open) => {
            if (!open) {
              setStartTarget(null);
            }
          }}
          onStart={handleStart}
        />
      ) : null}

      {completeTarget ? (
        <CompleteSprintDialog
          open
          sprint={completeTarget}
          incompleteCount={incompleteCount}
          targetSprints={sprints.sprints}
          onOpenChange={(open) => {
            if (!open) {
              setCompleteTarget(null);
            }
          }}
          onComplete={handleComplete}
        />
      ) : null}

      <ArchiveDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t("deleteTitle")}
        description={t("deleteDescription", { name: deleteTarget?.name ?? "" })}
        confirmLabel={t("deleteConfirm")}
        pendingLabel={t("deleting")}
        pending={mutations.deleteSprint.isPending}
        error={deleteError}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export { SprintPlanningView };
