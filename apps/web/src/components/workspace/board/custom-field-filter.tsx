"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";

import type { WorkspaceCustomField } from "@/lib/api/workspace";

interface CustomFieldFilterProps {
  field: WorkspaceCustomField;
  value: string;
  onChange(value: string | null): void;
}

function CustomFieldFilter({ field, value, onChange }: CustomFieldFilterProps) {
  const t = useTranslations("BoardFilters");
  const [draft, setDraft] = useState(value);
  const inputId = `board-filter-${field.key}`;
  const label = field.name;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  function commit(next: string): void {
    const trimmed = next.trim();
    onChange(trimmed.length > 0 ? trimmed : null);
  }

  if (field.type === "select") {
    return (
      <label htmlFor={inputId} className="flex min-w-0 flex-col gap-1 text-xs font-medium">
        {label}
        <select
          id={inputId}
          className="h-11 min-w-0 max-w-48 rounded-md border border-input bg-card px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          value={value}
          onChange={(event) => onChange(event.target.value || null)}
        >
          <option value="">{t("anyCustomValue", { name: field.name })}</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <label htmlFor={inputId} className="flex min-w-0 flex-col gap-1 text-xs font-medium">
      {label}
      <Input
        id={inputId}
        type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"}
        step={field.type === "number" ? "any" : undefined}
        value={draft}
        className="h-11 max-w-48 sm:h-9"
        onChange={(event) => {
          setDraft(event.target.value);

          if (field.type === "date") {
            commit(event.target.value);
          }
        }}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(draft);
          }
        }}
      />
    </label>
  );
}

export { CustomFieldFilter };
