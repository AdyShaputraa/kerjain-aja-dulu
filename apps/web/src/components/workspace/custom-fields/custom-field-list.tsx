"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { WorkspaceCustomField } from "@/lib/api/workspace";

interface CustomFieldListProps {
  fields: WorkspaceCustomField[];
  canManage: boolean;
  pendingDeleteId: string | null;
  onEdit(field: WorkspaceCustomField): void;
  onDelete(field: WorkspaceCustomField): void;
}

function CustomFieldList({
  fields,
  canManage,
  pendingDeleteId,
  onEdit,
  onDelete,
}: CustomFieldListProps) {
  const t = useTranslations("CustomFields");

  return (
    <ul aria-label={t("listLabel")} className="space-y-3">
      {fields.map((field) => (
        <li key={field.id} className="rounded-lg border border-border bg-card p-4 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold break-words">{field.name}</h3>
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {t(`types.${field.type}`)}
                </span>
                {field.required ? (
                  <span className="rounded-md bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">
                    {t("requiredBadge")}
                  </span>
                ) : null}
              </div>
              <p className="font-mono text-xs text-muted-foreground">{field.key}</p>
              {field.type === "select" && field.options.length > 0 ? (
                <ul
                  aria-label={t("optionsFor", { name: field.name })}
                  className="flex flex-wrap gap-1.5"
                >
                  {field.options.map((option) => (
                    <li
                      key={option}
                      className="rounded-md border border-border bg-background px-1.5 py-0.5 text-xs"
                    >
                      {option}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {canManage ? (
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => onEdit(field)}>
                  <Pencil aria-hidden="true" />
                  {t("editAction", { name: field.name })}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  disabled={pendingDeleteId === field.id}
                  onClick={() => onDelete(field)}
                >
                  <Trash2 aria-hidden="true" />
                  {t("deleteAction", { name: field.name })}
                </Button>
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export { CustomFieldList };
