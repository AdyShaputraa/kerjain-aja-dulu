"use client";

import { useTranslations } from "next-intl";

import { CUSTOM_FIELD_TYPES } from "./field-types";

import type { CustomFieldType } from "@/lib/api/workspace";

interface FieldTypeSelectProps {
  value: CustomFieldType;
  disabled?: boolean;
  onChange(type: CustomFieldType): void;
}

function FieldTypeSelect({ value, disabled = false, onChange }: FieldTypeSelectProps) {
  const t = useTranslations("CustomFields");

  return (
    <select
      id="custom-field-type"
      aria-label={t("typeLabel")}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as CustomFieldType)}
      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
    >
      {CUSTOM_FIELD_TYPES.map((type) => (
        <option key={type} value={type}>
          {t(`types.${type}`)}
        </option>
      ))}
    </select>
  );
}

export { FieldTypeSelect };
