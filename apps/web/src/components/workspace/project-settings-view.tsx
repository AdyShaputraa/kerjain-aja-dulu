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
import { useProject, useProjectAccess, useWorkspaceMutations } from "@/lib/workspace/use-workspace";

import { ArchiveDialog } from "./archive-dialog";
import { Breadcrumbs } from "./breadcrumbs";
import { FavoriteToggle } from "./favorite-toggle";
import { ProjectAccessList } from "./project-access-list";
import { workspaceErrorMessage } from "./workspace-errors";

import type { ProjectAccessMember, WorkspaceRole } from "@/lib/api/workspace";

function ProjectSettingsView({ projectId }: { projectId: string }) {
  const t = useTranslations("ProjectSettings");
  const common = useTranslations("Settings");
  const router = useRouter();
  const projectQuery = useProject(projectId);
  const accessQuery = useProjectAccess(projectId);
  const mutations = useWorkspaceMutations(accessQuery.membership?.organizationId);
  const [form, setForm] = useState({ name: "", key: "", description: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const project = projectQuery.project;

  useEffect(() => {
    if (!project) {
      return;
    }

    setForm({
      name: project.name,
      key: project.key,
      description: project.description ?? "",
    });
  }, [project]);

  if (projectQuery.isLoading || accessQuery.isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={5} />
      </div>
    );
  }

  if (projectQuery.isError || accessQuery.isError) {
    const error = projectQuery.error ?? accessQuery.error;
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
            void projectQuery.refetch();
            void accessQuery.refetch();
          }}
        />
      </div>
    );
  }

  if (!project || !accessQuery.session) {
    return null;
  }

  const currentProject = project;
  const actorUserId = accessQuery.session.user.id;
  const self = accessQuery.members.find((member) => member.userId === actorUserId);
  const canManage = (self?.effectiveRole ?? accessQuery.membership?.role ?? "viewer") !== "viewer";
  const canManageAccess =
    accessQuery.membership?.role === "owner" || accessQuery.membership?.role === "admin";
  const archived = currentProject.archivedAt !== null;
  const favoriteLabel = currentProject.isFavorite
    ? t("unfavorite", { name: currentProject.name })
    : t("favorite", { name: currentProject.name });
  const pendingAccessUserId =
    mutations.setProjectAccess.isPending && mutations.setProjectAccess.variables
      ? mutations.setProjectAccess.variables.userId
      : mutations.removeProjectAccess.isPending && mutations.removeProjectAccess.variables
        ? mutations.removeProjectAccess.variables.userId
        : null;

  function announce(message: string): void {
    setAnnouncement(message);
    toast.success(message);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    try {
      await mutations.updateProject.mutateAsync({
        projectId: currentProject.id,
        values: {
          name: form.name.trim(),
          key: form.key.trim(),
          description: form.description.trim().length > 0 ? form.description.trim() : null,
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
      await mutations.archiveProject.mutateAsync({
        projectId: currentProject.id,
        archived: !archived,
      });
      setArchiveOpen(false);
      toast.success(t(archived ? "restoredMessage" : "archivedMessage"));
      router.push("/projects");
    } catch (cause) {
      setArchiveError(workspaceErrorMessage(cause, common));
    }
  }

  async function handleFavorite(): Promise<void> {
    try {
      await mutations.favoriteProject.mutateAsync({
        projectId: currentProject.id,
        favorite: !currentProject.isFavorite,
      });
      announce(t(currentProject.isFavorite ? "unfavoritedMessage" : "favoritedMessage"));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, common));
    }
  }

  async function handleOverride(
    member: ProjectAccessMember,
    role: WorkspaceRole | null,
  ): Promise<void> {
    try {
      if (role) {
        await mutations.setProjectAccess.mutateAsync({
          projectId: currentProject.id,
          userId: member.userId,
          role,
        });
      } else {
        await mutations.removeProjectAccess.mutateAsync({
          projectId: currentProject.id,
          userId: member.userId,
        });
      }
      announce(t("overrideSaved", { name: member.name ?? member.email }));
    } catch (cause) {
      toast.error(workspaceErrorMessage(cause, common));
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Breadcrumbs
        label={t("breadcrumbsLabel")}
        items={[
          { label: t("dashboard"), href: "/dashboard" },
          { label: t("projects"), href: "/projects" },
          { label: currentProject.name, href: `/projects/${currentProject.id}` },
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
              {currentProject.name}
            </h1>
            <FavoriteToggle
              favorite={currentProject.isFavorite}
              label={favoriteLabel}
              pending={mutations.favoriteProject.isPending}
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
          aria-labelledby="project-general-heading"
          className="rounded-lg border border-border bg-card p-5 shadow-soft"
        >
          <h2 id="project-general-heading" className="text-lg font-semibold tracking-tight">
            {t("generalHeading")}
          </h2>

          <form onSubmit={(event) => void handleSave(event)} className="mt-4 space-y-4">
            {formError ? <FormAlert message={formError} /> : null}

            <div className="space-y-2">
              <label htmlFor="settings-project-name" className="text-sm font-medium">
                {t("name")}
              </label>
              <Input
                id="settings-project-name"
                value={form.name}
                maxLength={100}
                required
                disabled={!canManage}
                onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="settings-project-key" className="text-sm font-medium">
                {t("key")}
              </label>
              <Input
                id="settings-project-key"
                value={form.key}
                minLength={2}
                maxLength={10}
                required
                disabled={!canManage}
                aria-describedby="settings-project-key-hint"
                className="uppercase"
                onChange={(event) =>
                  setForm((value) => ({ ...value, key: event.target.value.toUpperCase() }))
                }
              />
              <p id="settings-project-key-hint" className="text-xs text-muted-foreground">
                {t("keyHint")}
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="settings-project-description" className="text-sm font-medium">
                {t("descriptionField")}
              </label>
              <textarea
                id="settings-project-description"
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

            {canManage ? (
              <Button type="submit" disabled={mutations.updateProject.isPending}>
                <Save aria-hidden="true" />
                {mutations.updateProject.isPending ? common("saving") : common("save")}
              </Button>
            ) : null}
          </form>
        </section>

        <section
          aria-labelledby="project-archive-heading"
          className="rounded-lg border border-border bg-card p-5 shadow-soft"
        >
          <h2 id="project-archive-heading" className="text-lg font-semibold tracking-tight">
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

      <section
        aria-labelledby="project-access-heading"
        className="rounded-lg border border-border bg-card p-5 shadow-soft"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="project-access-heading" className="text-lg font-semibold tracking-tight">
              {t("accessHeading")}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {canManageAccess ? t("accessDescription") : t("accessReadOnly")}
            </p>
          </div>
          {!canManageAccess ? (
            <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
              {common("readOnly")}
            </span>
          ) : null}
        </div>

        <div className="mt-4">
          {accessQuery.members.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("accessEmpty")}</p>
          ) : (
            <ProjectAccessList
              members={accessQuery.members}
              actorUserId={actorUserId}
              canManage={canManageAccess}
              pendingUserId={pendingAccessUserId}
              onChangeOverride={(member, role) => void handleOverride(member, role)}
            />
          )}
        </div>
      </section>

      <ArchiveDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={archived ? common("restoreTitle") : common("archiveTitle")}
        description={
          archived
            ? common("restoreDescription", { name: currentProject.name })
            : common("archiveDescriptionDialog", { name: currentProject.name })
        }
        confirmLabel={archived ? common("restore") : common("archive")}
        pendingLabel={common("archiving")}
        pending={mutations.archiveProject.isPending}
        error={archiveError}
        onConfirm={handleArchive}
      />
    </div>
  );
}

export { ProjectSettingsView };
