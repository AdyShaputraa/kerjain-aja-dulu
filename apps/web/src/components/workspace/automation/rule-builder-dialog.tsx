"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import type {
  AutomationAction,
  AutomationActionType,
  AutomationRule,
  CreateAutomationRuleInput,
} from "@/lib/api/automation";

interface AutomationOptions {
  lists: { id: string; name: string }[];
  labels: { id: string; name: string }[];
  members: { userId: string; name: string | null; email: string }[];
}

interface RuleBuilderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: AutomationOptions;
  initialRule: AutomationRule | null;
  onSubmit: (input: CreateAutomationRuleInput) => Promise<void>;
}

const ACTION_TYPES: AutomationActionType[] = [
  "set_assignee",
  "add_label",
  "remove_label",
  "send_notification",
];

function emptyAction(type: AutomationActionType = "set_assignee"): AutomationAction {
  return { type };
}

function RuleBuilderDialog({
  open,
  onOpenChange,
  options,
  initialRule,
  onSubmit,
}: RuleBuilderDialogProps) {
  const t = useTranslations("Automation");
  const [name, setName] = useState("");
  const [fromListId, setFromListId] = useState("");
  const [toListId, setToListId] = useState("");
  const [actions, setActions] = useState<AutomationAction[]>([emptyAction()]);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName(initialRule?.name ?? "");
    setFromListId(initialRule?.triggerConfig.fromListId ?? "");
    setToListId(initialRule?.triggerConfig.toListId ?? "");
    setActions(
      initialRule && initialRule.actions.length > 0 ? initialRule.actions : [emptyAction()],
    );
    setEnabled(initialRule?.enabled ?? true);
    setError(null);
  }, [open, initialRule]);

  function updateAction(index: number, patch: Partial<AutomationAction>): void {
    setActions((current) =>
      current.map((action, position) => (position === index ? { ...action, ...patch } : action)),
    );
  }

  function changeActionType(index: number, type: AutomationActionType): void {
    setActions((current) =>
      current.map((action, position) =>
        position === index
          ? { type, ...(type === "send_notification" ? { title: "", body: "" } : {}) }
          : action,
      ),
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    if (name.trim().length === 0) {
      setError(t("errors.nameRequired"));
      return;
    }

    if (!toListId) {
      setError(t("errors.toListRequired"));
      return;
    }

    if (fromListId && fromListId === toListId) {
      setError(t("errors.sameList"));
      return;
    }

    for (const action of actions) {
      if (
        (action.type === "set_assignee" || action.type === "send_notification") &&
        !action.userId
      ) {
        setError(t("errors.targetRequired"));
        return;
      }

      if ((action.type === "add_label" || action.type === "remove_label") && !action.labelId) {
        setError(t("errors.targetRequired"));
        return;
      }
    }

    setSaving(true);

    try {
      await onSubmit({
        name: name.trim(),
        triggerConfig: {
          toListId,
          ...(fromListId ? { fromListId } : {}),
        },
        actions: actions.map((action) => {
          if (action.type === "set_assignee") {
            return { type: action.type, userId: action.userId ?? "" };
          }

          if (action.type === "add_label" || action.type === "remove_label") {
            return { type: action.type, labelId: action.labelId ?? "" };
          }

          return {
            type: action.type,
            userId: action.userId ?? "",
            ...(action.title ? { title: action.title } : {}),
            ...(action.body ? { body: action.body } : {}),
          };
        }),
        enabled,
      });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("errors.generic"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initialRule ? t("builder.editTitle") : t("builder.createTitle")}
          </DialogTitle>
          <DialogDescription>{t("builder.description")}</DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-1">
            <label htmlFor="automation-name" className="text-sm font-medium">
              {t("builder.name")}
            </label>
            <Input
              id="automation-name"
              value={name}
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="automation-from" className="text-sm font-medium">
                {t("builder.fromList")}
              </label>
              <select
                id="automation-from"
                value={fromListId}
                onChange={(event) => setFromListId(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-2 text-sm"
              >
                <option value="">{t("builder.anyList")}</option>
                {options.lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="automation-to" className="text-sm font-medium">
                {t("builder.toList")}
              </label>
              <select
                id="automation-to"
                value={toListId}
                onChange={(event) => setToListId(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-2 text-sm"
                required
              >
                <option value="">{t("builder.selectList")}</option>
                {options.lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("builder.actions")}</legend>
            {actions.map((action, index) => (
              <div key={index} className="space-y-2 rounded-md border border-border p-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <label htmlFor={`action-type-${index}`} className="text-xs font-medium">
                      {t("builder.actionType")}
                    </label>
                    <select
                      id={`action-type-${index}`}
                      value={action.type}
                      onChange={(event) =>
                        changeActionType(index, event.target.value as AutomationActionType)
                      }
                      className="h-10 w-full rounded-md border border-input bg-card px-2 text-sm"
                    >
                      {ACTION_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(`actionTypes.${type}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("builder.removeAction")}
                    disabled={actions.length === 1}
                    onClick={() =>
                      setActions((current) => current.filter((_, position) => position !== index))
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>

                {action.type === "set_assignee" || action.type === "send_notification" ? (
                  <div className="space-y-1">
                    <label htmlFor={`action-user-${index}`} className="text-xs font-medium">
                      {t("builder.member")}
                    </label>
                    <select
                      id={`action-user-${index}`}
                      value={action.userId ?? ""}
                      onChange={(event) => updateAction(index, { userId: event.target.value })}
                      className="h-10 w-full rounded-md border border-input bg-card px-2 text-sm"
                    >
                      <option value="">{t("builder.selectMember")}</option>
                      {options.members.map((member) => (
                        <option key={member.userId} value={member.userId}>
                          {member.name ?? member.email}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label htmlFor={`action-label-${index}`} className="text-xs font-medium">
                      {t("builder.label")}
                    </label>
                    <select
                      id={`action-label-${index}`}
                      value={action.labelId ?? ""}
                      onChange={(event) => updateAction(index, { labelId: event.target.value })}
                      className="h-10 w-full rounded-md border border-input bg-card px-2 text-sm"
                    >
                      <option value="">{t("builder.selectLabel")}</option>
                      {options.labels.map((label) => (
                        <option key={label.id} value={label.id}>
                          {label.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {action.type === "send_notification" ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor={`action-title-${index}`} className="text-xs font-medium">
                        {t("builder.notificationTitle")}
                      </label>
                      <Input
                        id={`action-title-${index}`}
                        value={action.title ?? ""}
                        maxLength={160}
                        onChange={(event) => updateAction(index, { title: event.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor={`action-body-${index}`} className="text-xs font-medium">
                        {t("builder.notificationBody")}
                      </label>
                      <Input
                        id={`action-body-${index}`}
                        value={action.body ?? ""}
                        maxLength={500}
                        onChange={(event) => updateAction(index, { body: event.target.value })}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActions((current) => [...current, emptyAction()])}
              disabled={actions.length >= 10}
            >
              <Plus aria-hidden="true" />
              {t("builder.addAction")}
            </Button>
          </fieldset>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="size-4 rounded border-input"
            />
            {t("builder.enabled")}
          </label>

          {error ? <FormAlert message={error} /> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { RuleBuilderDialog };
export type { AutomationOptions };
