"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface OptionsEditorProps {
  options: string[];
  disabled?: boolean;
  error?: string | null;
  onChange(options: string[]): void;
}

function OptionsEditor({ options, disabled = false, error, onChange }: OptionsEditorProps) {
  const t = useTranslations("CustomFields");

  function move(index: number, direction: -1 | 1): void {
    const target = index + direction;

    if (target < 0 || target >= options.length) {
      return;
    }

    const next = [...options];
    const [entry] = next.splice(index, 1);

    if (entry === undefined) {
      return;
    }

    next.splice(target, 0, entry);
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{t("optionsLabel")}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || options.length >= 50}
          onClick={() => onChange([...options, ""])}
        >
          <Plus aria-hidden="true" />
          {t("addOption")}
        </Button>
      </div>

      {options.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("optionsEmpty")}</p>
      ) : (
        <ul className="space-y-2">
          {options.map((option, index) => (
            <li key={index} className="flex items-center gap-1.5">
              <Input
                value={option}
                maxLength={80}
                disabled={disabled}
                aria-label={t("optionLabel", { number: index + 1 })}
                className="h-9 flex-1"
                onChange={(event) => {
                  const next = [...options];
                  next[index] = event.target.value;
                  onChange(next);
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                disabled={disabled || index === 0}
                aria-label={t("moveOptionUp", { number: index + 1 })}
                onClick={() => move(index, -1)}
              >
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                disabled={disabled || index === options.length - 1}
                aria-label={t("moveOptionDown", { number: index + 1 })}
                onClick={() => move(index, 1)}
              >
                <ArrowDown aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 text-muted-foreground"
                disabled={disabled}
                aria-label={t("removeOption", { number: index + 1 })}
                onClick={() => onChange(options.filter((_, position) => position !== index))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t("optionsHint")}</p>
      )}
    </div>
  );
}

export { OptionsEditor };
