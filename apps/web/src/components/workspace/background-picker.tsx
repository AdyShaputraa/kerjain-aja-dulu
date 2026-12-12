"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { BOARD_BACKGROUND_CLASSES } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

import type { BoardBackgroundPreset } from "@/lib/api/workspace";

const PRESETS: BoardBackgroundPreset[] = ["ocean", "sunset", "forest", "plum", "slate", "sand"];

interface BackgroundPickerProps {
  value: BoardBackgroundPreset;
  onChange: (preset: BoardBackgroundPreset) => void;
  disabled?: boolean;
}

function BackgroundPicker({ value, onChange, disabled = false }: BackgroundPickerProps) {
  const t = useTranslations("BoardSettings");

  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-medium">{t("backgroundLabel")}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PRESETS.map((preset) => {
          const selected = value === preset;

          return (
            <label
              key={preset}
              className={cn(
                "relative flex h-16 cursor-pointer items-center justify-center rounded-md text-sm font-medium text-white shadow-soft transition focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
                BOARD_BACKGROUND_CLASSES[preset],
                selected && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name="board-background"
                value={preset}
                checked={selected}
                disabled={disabled}
                onChange={() => onChange(preset)}
                className="sr-only"
              />
              <span>{t(`presets.${preset}`)}</span>
              {selected ? (
                <Check className="absolute top-2 right-2 size-4" aria-hidden="true" />
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export { BackgroundPicker };
