"use client";

import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";

import { LABEL_COLOR_OPTIONS, labelColorValue, type LabelColorName } from "./label-colors";

import type { CardDetailMutations } from "@/lib/board/use-card-details";
import type { WorkspaceLabel } from "@/lib/api/workspace";

interface LabelPickerProps {
  labels: WorkspaceLabel[];
  selected: WorkspaceLabel[];
  readOnly: boolean;
  mutations: CardDetailMutations;
}

export function LabelPicker({ labels, selected, readOnly, mutations }: LabelPickerProps) {
  const t = useTranslations("CardDetail");
  const newNameId = useId();
  const [managerOpen, setManagerOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<LabelColorName>("blue");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingColor, setEditingColor] = useState<LabelColorName>("blue");
  const [error, setError] = useState<string | null>(null);
  const selectedIds = new Set(selected.map((label) => label.id));

  async function handleToggle(label: WorkspaceLabel): Promise<void> {
    setError(null);

    try {
      if (selectedIds.has(label.id)) {
        await mutations.unassignLabel.mutateAsync(label.id);
        toast.success(t("labelRemoved", { name: label.name }));
      } else {
        await mutations.assignLabel.mutateAsync(label.id);
        toast.success(t("labelAssigned", { name: label.name }));
      }
    } catch (cause) {
      const message = workspaceErrorMessage(cause, t);

      setError(message);
      toast.error(message);
    }
  }

  async function handleCreate(): Promise<void> {
    const name = newName.trim();

    if (name.length === 0) {
      setError(t("labelNameRequired"));
      return;
    }

    setError(null);

    try {
      await mutations.createLabel.mutateAsync({ name, color: newColor });
      setNewName("");
      toast.success(t("labelCreated", { name }));
    } catch (cause) {
      const message = workspaceErrorMessage(cause, t);

      setError(message);
      toast.error(message);
    }
  }

  function startEditing(label: WorkspaceLabel): void {
    setError(null);
    setEditingId(label.id);
    setEditingName(label.name);
    setEditingColor(
      (LABEL_COLOR_OPTIONS as readonly string[]).includes(label.color)
        ? (label.color as LabelColorName)
        : "blue",
    );
  }

  async function handleUpdate(label: WorkspaceLabel): Promise<void> {
    const name = editingName.trim();

    if (name.length === 0) {
      setError(t("labelNameRequired"));
      return;
    }

    setError(null);

    try {
      await mutations.updateLabel.mutateAsync({
        labelId: label.id,
        values: {
          name,
          color: editingColor,
        },
      });
      setEditingId(null);
      toast.success(t("labelUpdated"));
    } catch (cause) {
      const message = workspaceErrorMessage(cause, t);

      setError(message);
      toast.error(message);
    }
  }

  async function handleDelete(label: WorkspaceLabel): Promise<void> {
    setError(null);

    try {
      await mutations.deleteLabel.mutateAsync(label.id);
      toast.success(t("labelDeleted", { name: label.name }));
    } catch (cause) {
      const message = workspaceErrorMessage(cause, t);

      setError(message);
      toast.error(message);
    }
  }

  const busy =
    mutations.assignLabel.isPending ||
    mutations.unassignLabel.isPending ||
    mutations.createLabel.isPending ||
    mutations.updateLabel.isPending ||
    mutations.deleteLabel.isPending;

  return (
    <div className="space-y-3">
      {selected.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("labelsSelectedEmpty")}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("labelsSelectedLabel")}>
          {selected.map((label) => (
            <li
              key={label.id}
              className="flex items-center gap-1.5 rounded-full border border-border bg-muted/40 py-0.5 pr-1 pl-2 text-xs"
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: labelColorValue(label.color) }}
              />
              <span className="max-w-28 truncate font-medium">{label.name}</span>
              {!readOnly ? (
                <button
                  type="button"
                  onClick={() => void handleToggle(label)}
                  disabled={busy}
                  aria-label={t("removeLabel", { name: label.name })}
                  className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {labels.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("labelsEmpty")}</p>
      ) : (
        <ul className="space-y-1">
          {labels.map((label) => (
            <li key={label.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs hover:bg-muted">
                <input
                  type="checkbox"
                  checked={selectedIds.has(label.id)}
                  disabled={readOnly || busy}
                  onChange={() => void handleToggle(label)}
                  className="size-3.5 rounded border-input accent-primary"
                />
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ backgroundColor: labelColorValue(label.color) }}
                />
                <span className="min-w-0 flex-1 truncate">{label.name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {readOnly ? null : (
        <div className="space-y-2 border-t border-border pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            aria-expanded={managerOpen}
            onClick={() => setManagerOpen((value) => !value)}
          >
            {managerOpen ? t("hideLabelManager") : t("manageLabels")}
          </Button>

          {managerOpen ? (
            <div className="space-y-3">
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleCreate();
                }}
              >
                <div>
                  <label htmlFor={newNameId} className="text-xs font-medium">
                    {t("newLabelName")}
                  </label>
                  <input
                    id={newNameId}
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    maxLength={30}
                    placeholder={t("labelNamePlaceholder")}
                    className="mt-1 flex h-8 w-full rounded-md border border-input bg-card px-2 text-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label htmlFor={`${newNameId}-color`} className="text-xs font-medium">
                      {t("newLabelColor")}
                    </label>
                    <select
                      id={`${newNameId}-color`}
                      value={newColor}
                      onChange={(event) => setNewColor(event.target.value as LabelColorName)}
                      className="mt-1 flex h-8 w-full rounded-md border border-input bg-card px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      {LABEL_COLOR_OPTIONS.map((color) => (
                        <option key={color} value={color}>
                          {t(`colors.${color}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button type="submit" size="sm" disabled={mutations.createLabel.isPending}>
                    <Plus aria-hidden="true" />
                    {t("createLabel")}
                  </Button>
                </div>
              </form>

              {labels.length > 0 ? (
                <ul className="space-y-1.5">
                  {labels.map((label) =>
                    editingId === label.id ? (
                      <li
                        key={label.id}
                        className="space-y-1.5 rounded-md border border-border p-2"
                      >
                        <label className="sr-only" htmlFor={`edit-label-${label.id}`}>
                          {t("editLabel", { name: label.name })}
                        </label>
                        <input
                          id={`edit-label-${label.id}`}
                          value={editingName}
                          onChange={(event) => setEditingName(event.target.value)}
                          maxLength={30}
                          className="flex h-7 w-full rounded-md border border-input bg-card px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                        />
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={t("newLabelColor")}
                            value={editingColor}
                            onChange={(event) =>
                              setEditingColor(event.target.value as LabelColorName)
                            }
                            className="h-7 flex-1 rounded-md border border-input bg-card px-1.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                          >
                            {LABEL_COLOR_OPTIONS.map((color) => (
                              <option key={color} value={color}>
                                {t(`colors.${color}`)}
                              </option>
                            ))}
                          </select>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            aria-label={t("saveLabel", { name: label.name })}
                            disabled={mutations.updateLabel.isPending}
                            onClick={() => void handleUpdate(label)}
                          >
                            <Check aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            aria-label={t("cancelLabel", { name: label.name })}
                            onClick={() => setEditingId(null)}
                          >
                            <X aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    ) : (
                      <li
                        key={label.id}
                        className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2 rounded-full"
                          style={{ backgroundColor: labelColorValue(label.color) }}
                        />
                        <span className="min-w-0 flex-1 truncate">{label.name}</span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-6"
                          aria-label={t("editLabel", { name: label.name })}
                          onClick={() => startEditing(label)}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-6 text-danger"
                          aria-label={t("deleteLabel", { name: label.name })}
                          disabled={mutations.deleteLabel.isPending}
                          onClick={() => void handleDelete(label)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </li>
                    ),
                  )}
                </ul>
              ) : null}
            </div>
          ) : null}

          {error ? <FormAlert message={error} /> : null}
        </div>
      )}

      {busy ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t("labelsSaving")}
        </p>
      ) : null}
    </div>
  );
}
