"use client";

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

import { FieldTypeSelect } from "./field-type-select";
import { OptionsEditor } from "./options-editor";

import type {
  CreateCustomFieldInput,
  CustomFieldType,
  WorkspaceCustomField,
} from "@/lib/api/workspace";

interface CustomFieldDialogProps {
  open: boolean;
  field: WorkspaceCustomField | null;
  pending: boolean;
  error: string | null;
  onOpenChange(open: boolean): void;
  onSubmit(input: CreateCustomFieldInput): Promise<void>;
}

interface FormErrors {
  name?: string;
  key?: string;
  options?: string;
}

function slugFromName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function CustomFieldDialog({
  open,
  field,
  pending,
  error,
  onOpenChange,
  onSubmit,
}: CustomFieldDialogProps) {
  const t = useTranslations("CustomFields");
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [type, setType] = useState<CustomFieldType>("text");
  const [options, setOptions] = useState<string[]>([]);
  const [required, setRequired] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (!open) {
      return;
    }

    setName(field?.name ?? "");
    setKey(field?.key ?? "");
    setKeyTouched(field !== null);
    setType(field?.type ?? "text");
    setOptions(field?.options ?? []);
    setRequired(field?.required ?? false);
    setErrors({});
  }, [open, field]);

  function handleNameChange(value: string): void {
    setName(value);

    if (!keyTouched) {
      setKey(slugFromName(value));
    }
  }

  function validate(): { name: string; key: string; options: string[] } | null {
    const next: FormErrors = {};
    const trimmedName = name.trim();
    const normalizedKey = key.trim().toLowerCase();
    const cleanedOptions = options.map((option) => option.trim()).filter(Boolean);

    if (trimmedName.length === 0) {
      next.name = t("validation.nameRequired");
    } else if (trimmedName.length > 80) {
      next.name = t("validation.nameTooLong");
    }

    if (normalizedKey.length === 0) {
      next.key = t("validation.keyRequired");
    } else if (!/^[a-z0-9_]+$/.test(normalizedKey)) {
      next.key = t("validation.keyFormat");
    }

    if (type === "select") {
      if (cleanedOptions.length === 0) {
        next.options = t("validation.optionsRequired");
      } else if (
        new Set(cleanedOptions.map((option) => option.toLowerCase())).size !== cleanedOptions.length
      ) {
        next.options = t("validation.optionsUnique");
      }
    }

    setErrors(next);

    if (Object.keys(next).length > 0) {
      return null;
    }

    return { name: trimmedName, key: normalizedKey, options: cleanedOptions };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const values = validate();

    if (values === null) {
      return;
    }

    await onSubmit({
      name: values.name,
      key: values.key,
      type,
      options: type === "select" ? values.options : [],
      required,
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{field ? t("editTitle") : t("createTitle")}</DialogTitle>
          <DialogDescription>
            {field ? t("editDescription") : t("createDescription")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <FormAlert message={error} /> : null}

          <div className="space-y-2">
            <label htmlFor="custom-field-name" className="text-sm font-medium">
              {t("nameLabel")}
            </label>
            <Input
              id="custom-field-name"
              value={name}
              maxLength={80}
              autoFocus
              disabled={pending}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "custom-field-name-error" : undefined}
              onChange={(event) => handleNameChange(event.target.value)}
            />
            {errors.name ? (
              <p id="custom-field-name-error" role="alert" className="text-xs text-danger">
                {errors.name}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <label htmlFor="custom-field-key" className="text-sm font-medium">
              {t("keyLabel")}
            </label>
            <Input
              id="custom-field-key"
              value={key}
              maxLength={40}
              disabled={pending}
              aria-invalid={Boolean(errors.key)}
              aria-describedby="custom-field-key-hint"
              className="font-mono lowercase"
              onChange={(event) => {
                setKeyTouched(true);
                setKey(event.target.value.toLowerCase());
              }}
            />
            <p id="custom-field-key-hint" className="text-xs text-muted-foreground">
              {t("keyHint")}
            </p>
            {errors.key ? (
              <p role="alert" className="text-xs text-danger">
                {errors.key}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <label htmlFor="custom-field-type" className="text-sm font-medium">
              {t("typeLabel")}
            </label>
            <FieldTypeSelect value={type} disabled={pending || field !== null} onChange={setType} />
            {field ? <p className="text-xs text-muted-foreground">{t("typeLockedHint")}</p> : null}
          </div>

          {type === "select" ? (
            <OptionsEditor
              options={options}
              disabled={pending}
              error={errors.options}
              onChange={setOptions}
            />
          ) : null}

          <div className="flex items-center gap-2">
            <input
              id="custom-field-required"
              type="checkbox"
              checked={required}
              disabled={pending}
              className="size-4 rounded border-input accent-primary"
              onChange={(event) => setRequired(event.target.checked)}
            />
            <label htmlFor="custom-field-required" className="text-sm">
              {t("requiredLabel")}
            </label>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? t("saving") : field ? t("save") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CustomFieldDialog };
