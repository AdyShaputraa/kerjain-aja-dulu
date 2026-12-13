"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";
import { Link } from "@/i18n/navigation";

import type { CardDetailMutations } from "@/lib/board/use-card-details";
import type { CardCustomField } from "@/lib/api/workspace";

interface CustomFieldSectionProps {
  fields: CardCustomField[];
  readOnly: boolean;
  mutations: CardDetailMutations;
  projectId?: string;
  canManage?: boolean;
}

function displayValue(field: CardCustomField, format: ReturnType<typeof useFormatter>): string {
  if (field.value === null || field.value === "") {
    return "—";
  }

  if (field.type === "date" && typeof field.value === "string") {
    return format.dateTime(new Date(`${field.value}T00:00:00.000Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  }

  if (field.type === "number" && typeof field.value === "number") {
    return format.number(field.value);
  }

  return String(field.value);
}

function DynamicFieldInput({
  field,
  readOnly,
  mutations,
}: {
  field: CardCustomField;
  readOnly: boolean;
  mutations: CardDetailMutations;
}) {
  const t = useTranslations("CardDetail");
  const format = useFormatter();
  const [draft, setDraft] = useState(field.value === null ? "" : String(field.value));
  const [error, setError] = useState<string | null>(null);
  const pending =
    (mutations.setCustomFieldValue.isPending &&
      mutations.setCustomFieldValue.variables?.fieldId === field.id) ||
    (mutations.clearCustomFieldValue.isPending &&
      mutations.clearCustomFieldValue.variables === field.id);

  async function save(raw: string): Promise<void> {
    const trimmed = raw.trim();

    if (trimmed.length === 0) {
      if (field.required) {
        setError(t("customFieldRequiredError"));
        return;
      }

      if (field.value === null) {
        setError(null);
        return;
      }

      try {
        await mutations.clearCustomFieldValue.mutateAsync(field.id);
        setError(null);
        toast.success(t("customFieldSaved", { name: field.name }));
      } catch (cause) {
        setError(workspaceErrorMessage(cause, t));
      }

      return;
    }

    let value: string | number = trimmed;

    if (field.type === "number") {
      const parsed = Number(trimmed);

      if (!Number.isFinite(parsed)) {
        setError(t("customFieldNumberError"));
        return;
      }

      value = parsed;
    }

    if (value === field.value || String(field.value) === String(value)) {
      setError(null);
      return;
    }

    try {
      await mutations.setCustomFieldValue.mutateAsync({ fieldId: field.id, value });
      setError(null);
      toast.success(t("customFieldSaved", { name: field.name }));
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    }
  }

  if (readOnly) {
    return (
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">
          {field.name}
          {field.required ? (
            <span aria-hidden="true" className="ml-0.5 text-danger">
              *
            </span>
          ) : null}
        </p>
        <p className="text-sm break-words">{displayValue(field, format)}</p>
      </div>
    );
  }

  const inputId = `card-custom-field-${field.id}`;
  const errorId = `${inputId}-error`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-xs font-medium text-muted-foreground">
        {field.name}
        {field.required ? (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        ) : null}
      </label>

      {field.type === "select" ? (
        <select
          id={inputId}
          value={typeof field.value === "string" ? field.value : ""}
          disabled={pending}
          aria-required={field.required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => void save(event.target.value)}
          className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <option value="">{t("customFieldNotSet")}</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <div className="flex gap-1.5">
          <Input
            id={inputId}
            type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"}
            step={field.type === "number" ? "any" : undefined}
            value={draft}
            maxLength={field.type === "text" ? 2000 : undefined}
            disabled={pending}
            aria-required={field.required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="h-9"
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => void save(draft)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void save(draft);
              }
            }}
          />
          {!field.required && field.value !== null ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => {
                setDraft("");
                void save("");
              }}
            >
              {t("customFieldClear")}
            </Button>
          ) : null}
        </div>
      )}

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CustomFieldSection({
  fields,
  readOnly,
  mutations,
  projectId,
  canManage = false,
}: CustomFieldSectionProps) {
  const t = useTranslations("CardDetail");

  if (fields.length === 0) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{t("customFieldsEmpty")}</p>
        {canManage && projectId ? (
          <Button asChild variant="link" size="sm" className="h-auto px-0">
            <Link href={`/projects/${projectId}/custom-fields`}>{t("customFieldsManage")}</Link>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {fields.map((field) => (
        <DynamicFieldInput
          key={`${field.id}:${String(field.value)}`}
          field={field}
          readOnly={readOnly}
          mutations={mutations}
        />
      ))}
    </div>
  );
}

export { CustomFieldSection };
