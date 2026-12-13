"use client";

import { LogIn, Plus, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { ArchiveDialog } from "@/components/workspace/archive-dialog";
import { Breadcrumbs } from "@/components/workspace/breadcrumbs";
import { CustomFieldDialog } from "@/components/workspace/custom-fields/custom-field-dialog";
import { CustomFieldList } from "@/components/workspace/custom-fields/custom-field-list";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import {
  useCustomFieldMutations,
  useProjectCustomFields,
} from "@/lib/custom-fields/use-custom-fields";
import { useProject, useProjectAccess } from "@/lib/workspace/use-workspace";

import type { CreateCustomFieldInput, WorkspaceCustomField } from "@/lib/api/workspace";

function CustomFieldsView({ projectId }: { projectId: string }) {
  const t = useTranslations("CustomFields");
  const projectQuery = useProject(projectId);
  const accessQuery = useProjectAccess(projectId);
  const fieldsQuery = useProjectCustomFields(projectId);
  const mutations = useCustomFieldMutations(accessQuery.membership?.organizationId, projectId);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceCustomField | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceCustomField | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  if (projectQuery.isLoading || accessQuery.isLoading || fieldsQuery.isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={5} />
      </div>
    );
  }

  if (projectQuery.isError || accessQuery.isError || fieldsQuery.isError) {
    const error = projectQuery.error ?? accessQuery.error ?? fieldsQuery.error;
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
            void fieldsQuery.refetch();
          }}
        />
      </div>
    );
  }

  const project = projectQuery.project;

  if (!project) {
    return null;
  }

  const self = accessQuery.members.find((member) => member.userId === accessQuery.session?.user.id);
  const role = self?.effectiveRole ?? accessQuery.membership?.role ?? "viewer";
  const canManage = role === "owner" || role === "admin";
  const pendingDeleteId =
    mutations.deleteCustomField.isPending && mutations.deleteCustomField.variables
      ? mutations.deleteCustomField.variables.id
      : null;

  async function handleSubmit(input: CreateCustomFieldInput): Promise<void> {
    setDialogError(null);

    try {
      if (editing) {
        await mutations.updateCustomField.mutateAsync({
          fieldId: editing.id,
          values: input,
        });
        toast.success(t("updatedMessage", { name: input.name }));
      } else {
        await mutations.createCustomField.mutateAsync(input);
        toast.success(t("createdMessage", { name: input.name }));
      }

      setAnnouncement(t("savedAnnouncement"));
      setCreateOpen(false);
      setEditing(null);
    } catch (cause) {
      setDialogError(workspaceErrorMessage(cause, t));
    }
  }

  async function handleDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }

    setDeleteError(null);

    try {
      await mutations.deleteCustomField.mutateAsync(deleteTarget);
      toast.success(t("deletedMessage", { name: deleteTarget.name }));
      setDeleteTarget(null);
    } catch (cause) {
      setDeleteError(workspaceErrorMessage(cause, t));
    }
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
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            {t("eyebrow", { key: project.key })}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("heading")}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/projects/${project.id}`}>{t("backToProject")}</Link>
          </Button>
          {canManage ? (
            <Button
              type="button"
              onClick={() => {
                setDialogError(null);
                setCreateOpen(true);
              }}
            >
              <Plus aria-hidden="true" />
              {t("create")}
            </Button>
          ) : null}
        </div>
      </header>

      {!canManage ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {t("readOnlyNotice")}
        </p>
      ) : null}

      <section aria-labelledby="custom-fields-heading" className="space-y-4">
        <h2 id="custom-fields-heading" className="text-lg font-semibold tracking-tight">
          {t("listHeading")}
        </h2>

        {fieldsQuery.customFields.length === 0 ? (
          <EmptyState
            icon={SlidersHorizontal}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              canManage ? (
                <Button
                  type="button"
                  onClick={() => {
                    setDialogError(null);
                    setCreateOpen(true);
                  }}
                >
                  <Plus aria-hidden="true" />
                  {t("createFirst")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <CustomFieldList
            fields={fieldsQuery.customFields}
            canManage={canManage}
            pendingDeleteId={pendingDeleteId}
            onEdit={(field) => {
              setDialogError(null);
              setEditing(field);
            }}
            onDelete={(field) => {
              setDeleteError(null);
              setDeleteTarget(field);
            }}
          />
        )}
      </section>

      <CustomFieldDialog
        open={createOpen || editing !== null}
        field={editing}
        pending={mutations.createCustomField.isPending || mutations.updateCustomField.isPending}
        error={dialogError}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
            setDialogError(null);
          }
        }}
        onSubmit={handleSubmit}
      />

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
        pending={mutations.deleteCustomField.isPending}
        error={deleteError}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export { CustomFieldsView };
