"use client";

import { Plus, Workflow } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/org-settings/confirm-dialog";
import { Breadcrumbs } from "@/components/workspace/breadcrumbs";
import {
  useAutomationMutations,
  useAutomationOptions,
  useAutomationRules,
} from "@/lib/automation/use-automation";
import { useProject, useProjectAccess } from "@/lib/workspace/use-workspace";

import { AutomationRuleList } from "./automation-rule-list";
import { RuleBuilderDialog } from "./rule-builder-dialog";
import { RunLogDialog } from "./run-log-dialog";

import type { AutomationRule, CreateAutomationRuleInput } from "@/lib/api/automation";

function AutomationView({ projectId }: { projectId: string }) {
  const t = useTranslations("Automation");
  const projectQuery = useProject(projectId);
  const access = useProjectAccess(projectId);
  const rules = useAutomationRules(projectId);
  const options = useAutomationOptions(projectId);
  const organizationId = access.membership?.organizationId;
  const mutations = useAutomationMutations(projectId, organizationId);
  const self = access.members.find((member) => member.userId === access.session?.user.id);
  const effectiveRole = self?.effectiveRole ?? access.membership?.role ?? "viewer";
  const canManage = effectiveRole === "owner" || effectiveRole === "admin";
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<AutomationRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AutomationRule | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [logTarget, setLogTarget] = useState<AutomationRule | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const pendingRuleId = mutations.update.isPending
    ? (mutations.update.variables?.ruleId ?? null)
    : mutations.remove.isPending
      ? (mutations.remove.variables ?? null)
      : null;

  async function handleSubmit(input: CreateAutomationRuleInput): Promise<void> {
    if (editing) {
      await mutations.update.mutateAsync({ ruleId: editing.id, values: input });
      toast.success(t("updated"));
    } else {
      await mutations.create.mutateAsync(input);
      toast.success(t("created"));
    }
  }

  async function toggle(rule: AutomationRule): Promise<void> {
    try {
      await mutations.update.mutateAsync({
        ruleId: rule.id,
        values: { enabled: !rule.enabled },
      });
      toast.success(rule.enabled ? t("disabledMessage") : t("enabledMessage"));
    } catch {
      toast.error(t("errors.generic"));
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) {
      return;
    }

    setDeleteError(null);

    try {
      await mutations.remove.mutateAsync(deleteTarget.id);
      toast.success(t("deleted"));
      setDeleteTarget(null);
    } catch {
      setDeleteError(t("errors.generic"));
    }
  }

  if (projectQuery.isLoading || rules.isLoading || access.isLoading) {
    return <LoadingState label={t("loading")} rows={6} />;
  }

  if (projectQuery.isError || rules.isError || access.isError) {
    return (
      <ErrorState
        title={t("errorTitle")}
        description={t("errorDescription")}
        retryLabel={t("retry")}
        onRetry={() => {
          void projectQuery.refetch();
          void rules.refetch();
          void access.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumbs
        label={t("breadcrumbLabel")}
        items={[
          { label: t("breadcrumbProjects"), href: "/projects" },
          {
            label: projectQuery.project?.name ?? "",
            href: `/projects/${projectId}`,
          },
          { label: t("eyebrow") },
        ]}
      />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("eyebrow")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              setEditing(null);
              setBuilderOpen(true);
            }}
            disabled={options.isLoading}
          >
            <Plus aria-hidden="true" />
            {t("newRule")}
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
        )}
      </header>

      {options.isError ? (
        <ErrorState
          title={t("optionsErrorTitle")}
          description={t("optionsErrorDescription")}
          retryLabel={t("retry")}
          onRetry={() => window.location.reload()}
        />
      ) : null}

      {rules.rules.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={
            canManage ? (
              <Button
                variant="outline"
                onClick={() => {
                  setEditing(null);
                  setBuilderOpen(true);
                }}
              >
                {t("newRule")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <AutomationRuleList
          rules={rules.rules}
          canManage={canManage}
          pendingRuleId={pendingRuleId}
          onEdit={(rule) => {
            setEditing(rule);
            setBuilderOpen(true);
          }}
          onDelete={(rule) => {
            setDeleteError(null);
            setDeleteTarget(rule);
          }}
          onToggle={(rule) => void toggle(rule)}
          onShowRuns={(rule) => {
            setLogTarget(rule);
            setLogOpen(true);
          }}
        />
      )}

      <RuleBuilderDialog
        open={builderOpen}
        onOpenChange={setBuilderOpen}
        options={options}
        initialRule={editing}
        onSubmit={handleSubmit}
      />

      <RunLogDialog rule={logTarget} open={logOpen} onOpenChange={setLogOpen} />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t("deleteTitle")}
        description={t("deleteDescription", { name: deleteTarget?.name ?? "" })}
        confirmLabel={t("delete")}
        pendingLabel={t("deleting")}
        onConfirm={confirmDelete}
        error={deleteError}
        pending={mutations.remove.isPending}
        destructive
      />
    </div>
  );
}

export { AutomationView };
