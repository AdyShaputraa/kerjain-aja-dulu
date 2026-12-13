"use client";

import { History, Pencil, Power, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { AutomationRule } from "@/lib/api/automation";

function actionSummary(rule: AutomationRule): string {
  return rule.actions
    .map((action) => action.type)
    .map((type) => type.replaceAll("_", " "))
    .join(", ");
}

function AutomationRuleList({
  rules,
  canManage,
  pendingRuleId,
  onEdit,
  onDelete,
  onToggle,
  onShowRuns,
}: {
  rules: AutomationRule[];
  canManage: boolean;
  pendingRuleId: string | null;
  onEdit: (rule: AutomationRule) => void;
  onDelete: (rule: AutomationRule) => void;
  onToggle: (rule: AutomationRule) => void;
  onShowRuns: (rule: AutomationRule) => void;
}) {
  const t = useTranslations("Automation");

  return (
    <ul className="space-y-3">
      {rules.map((rule) => (
        <li key={rule.id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{rule.name}</h2>
                <span
                  className={
                    rule.enabled
                      ? "rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success"
                      : "rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                  }
                >
                  {rule.enabled ? t("status.enabled") : t("status.disabled")}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("trigger", { listId: rule.triggerConfig.toListId })}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("actions", { actions: actionSummary(rule) })}
              </p>
            </div>

            <div className="flex flex-wrap gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onShowRuns(rule)}
                aria-label={t("viewRuns", { name: rule.name })}
              >
                <History aria-hidden="true" />
                {t("runLog")}
              </Button>
              {canManage ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={pendingRuleId === rule.id}
                    onClick={() => onToggle(rule)}
                  >
                    <Power aria-hidden="true" />
                    {rule.enabled ? t("disable") : t("enable")}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(rule)}>
                    <Pencil aria-hidden="true" />
                    {t("edit")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-danger"
                    onClick={() => onDelete(rule)}
                  >
                    <Trash2 aria-hidden="true" />
                    {t("delete")}
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export { AutomationRuleList };
