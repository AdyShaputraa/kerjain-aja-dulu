"use client";

import { Archive, LogIn, RotateCcw, Save, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import {
  useBoard,
  useProject,
  useProjectAccess,
  useWorkspaceMutations,
} from "@/lib/workspace/use-workspace";

import { ArchiveDialog } from "./archive-dialog";
import { BackgroundPicker } from "./background-picker";
import { Breadcrumbs } from "./breadcrumbs";
import { FavoriteToggle } from "./favorite-toggle";
import { workspaceErrorMessage } from "./workspace-errors";

import type { BoardBackgroundPreset } from "@/lib/api/workspace";

function BoardSettingsView({ boardId }: { boardId: string }) {
  const t = useTranslations("BoardSettings");
  const common = useTranslations("Settings");
  const router = useRouter();
  const boardQuery = useBoard(boardId);
  const board = boardQuery.board;
  const projectQuery = useProject(board?.projectId ?? "");
  const accessQuery = useProjectAccess(board?.projectId ?? "");
  const mutations = useWorkspaceMutations(accessQuery.membership?.organizationId);
  const [form, setForm] = useState({
    name: "",
    description: "",
    backgroundPreset: "ocean" as BoardBackgroundPreset,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (!board) {
      return;
    }

    setForm({
      name: board.name,
      description: board.description ?? "",
      backgroundPreset: board.backgroundPreset,
    });
  }, [board]);

  if (
    boardQuery.isLoading ||
    (Boolean(board) && (projectQuery.isLoading || accessQuery.isLoading))
  ) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={5} />
      </div>
    );
  }

  if (boardQuery.isError || (Boolean(board) && (projectQuery.isError || accessQuery.isError))) {
    const error = boardQuery.error ?? projectQuery.error ?? accessQuery.error;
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
          retryLabel={common("retry")}
          onRetry={() => {
            void boardQuery.refetch();
            void projectQuery.refetch();
            void accessQuery.refetch();
          }}
        />
      </div>
    );
  }

  if (!board || !accessQuery.session) {
    return null;
  }

  const currentBoard = board;
  const actorUserId = accessQuery.session.user.id;
  const self = accessQuery.members.find((member) => member.userId === actorUserId);
  const canManage = (self?.effectiveRole ?? accessQuery.membership?.role ?? "viewer") !== "viewer";
  const archived = currentBoard.archivedAt !== null;
  const project = projectQuery.project;
  const favoriteLabel = currentBoard.isFavorite
    ? t("unfavorite", { name: currentBoard.name })
    : t("favorite", { name: currentBoard.name });

  function announce(message: string): void {
    setAnnouncement(message);
    toast.success(message);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    try {
      await mutations.updateBoard.mutateAsync({
        boardId: currentBoard.id,
        values: {
          name: form.name.trim(),
          description: form.description.trim().length > 0 ? form.description.trim() : null,
          backgroundPreset: form.backgroundPreset,
        },
      });
      announce(t("savedMessage"));
    } catch (cause) {
      setFormError(workspaceErrorMessage(cause, common));
    }
  }

  async function handleArchive(): Promise<void> {
    setArchiveError(null);

    try {
      await mutations.archiveBoard.mutateAsync({
        boardId: currentBoard.id,
        archived: !archived,
      });
      setArchiveOpen(false);
      toast.success(t(archived ? "restoredMessage" : "archivedMessage"));
      router.push(`/projects/${currentBoard.projectId}`);
    } catch (cause) {
      setArchiveError(workspaceErrorMessage(cause, common));
    }
  }

  async function handleFavorite(): Promise<void> {
    try {
      await mutations.favoriteBoard.mutateAsync({
        boardId: currentBoard.id,
        favorite: !currentBoard.isFavorite,
      });
      announce(t(currentBoard.isFavorite ? "unfavoritedMessage" : "favoritedMessage"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, common));
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <Breadcrumbs
        label={t("breadcrumbsLabel")}
        items={[
          { label: t("dashboard"), href: "/dashboard" },
          { label: t("projects"), href: "/projects" },
          ...(project ? [{ label: project.name, href: `/projects/${project.id}` }] : []),
          { label: currentBoard.name, href: `/boards/${currentBoard.id}` },
          { label: t("title") },
        ]}
      />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground">
            <Settings className="size-3.5" aria-hidden="true" />
            {t("eyebrow")}
          </p>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {currentBoard.name}
            </h1>
            <FavoriteToggle
              favorite={currentBoard.isFavorite}
              label={favoriteLabel}
              pending={mutations.favoriteBoard.isPending}
              onToggle={() => void handleFavorite()}
            />
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {!canManage ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {common("readOnlyNotice")}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section
          aria-labelledby="board-general-heading"
          className="rounded-lg border border-border bg-card p-5 shadow-soft"
        >
          <h2 id="board-general-heading" className="text-lg font-semibold tracking-tight">
            {t("generalHeading")}
          </h2>

          <form onSubmit={(event) => void handleSave(event)} className="mt-4 space-y-4">
            {formError ? <FormAlert message={formError} /> : null}

            <div className="space-y-2">
              <label htmlFor="settings-board-name" className="text-sm font-medium">
                {t("name")}
              </label>
              <Input
                id="settings-board-name"
                value={form.name}
                maxLength={100}
                required
                disabled={!canManage}
                onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="settings-board-description" className="text-sm font-medium">
                {t("descriptionField")}
              </label>
              <textarea
                id="settings-board-description"
                value={form.description}
                rows={4}
                maxLength={1000}
                disabled={!canManage}
                onChange={(event) =>
                  setForm((value) => ({ ...value, description: event.target.value }))
                }
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              />
            </div>

            <BackgroundPicker
              value={form.backgroundPreset}
              disabled={!canManage}
              onChange={(preset) => setForm((value) => ({ ...value, backgroundPreset: preset }))}
            />

            {canManage ? (
              <Button type="submit" disabled={mutations.updateBoard.isPending}>
                <Save aria-hidden="true" />
                {mutations.updateBoard.isPending ? common("saving") : common("save")}
              </Button>
            ) : null}
          </form>
        </section>

        <section
          aria-labelledby="board-archive-heading"
          className="rounded-lg border border-border bg-card p-5 shadow-soft"
        >
          <h2 id="board-archive-heading" className="text-lg font-semibold tracking-tight">
            {common("archiveHeading")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{common("archiveDescription")}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            disabled={!canManage}
            onClick={() => {
              setArchiveError(null);
              setArchiveOpen(true);
            }}
          >
            {archived ? <RotateCcw aria-hidden="true" /> : <Archive aria-hidden="true" />}
            {archived ? common("restore") : common("archive")}
          </Button>
        </section>
      </div>

      <ArchiveDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={archived ? common("restoreTitle") : common("archiveTitle")}
        description={
          archived
            ? common("restoreDescription", { name: currentBoard.name })
            : common("archiveDescriptionDialog", { name: currentBoard.name })
        }
        confirmLabel={archived ? common("restore") : common("archive")}
        pendingLabel={common("archiving")}
        pending={mutations.archiveBoard.isPending}
        error={archiveError}
        onConfirm={handleArchive}
      />
    </div>
  );
}

export { BoardSettingsView };
