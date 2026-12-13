"use client";

import { useTranslations } from "next-intl";

import type { SprintCarryOverTarget, WorkspaceSprint } from "@/lib/api/workspace";

interface CarryOverChoiceProps {
  value: SprintCarryOverTarget;
  onChange: (value: SprintCarryOverTarget) => void;
  targetSprintId: string;
  onTargetChange: (value: string) => void;
  targetSprints: WorkspaceSprint[];
}

function CarryOverChoice({
  value,
  onChange,
  targetSprintId,
  onTargetChange,
  targetSprints,
}: CarryOverChoiceProps) {
  const t = useTranslations("Sprints");
  const canTargetSprint = targetSprints.length > 0;

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{t("carryOverLegend")}</legend>

      <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3">
        <input
          type="radio"
          name="carry-over"
          value="backlog"
          checked={value === "backlog"}
          onChange={() => onChange("backlog")}
          className="mt-1 size-4 accent-primary"
        />
        <span className="space-y-0.5">
          <span className="block text-sm font-medium">{t("carryOverBacklog")}</span>
          <span className="block text-xs text-muted-foreground">{t("carryOverBacklogHint")}</span>
        </span>
      </label>

      <label
        className={`flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 ${
          canTargetSprint ? "" : "opacity-60"
        }`}
      >
        <input
          type="radio"
          name="carry-over"
          value="sprint"
          checked={value === "sprint"}
          disabled={!canTargetSprint}
          onChange={() => onChange("sprint")}
          className="mt-1 size-4 accent-primary"
        />
        <span className="w-full space-y-2">
          <span className="block text-sm font-medium">{t("carryOverSprint")}</span>
          <span className="block text-xs text-muted-foreground">{t("carryOverSprintHint")}</span>
          {canTargetSprint ? (
            <>
              <label htmlFor="carry-over-target" className="mt-1 block text-xs font-medium">
                {t("targetSprintRequired")}
              </label>
              <select
                id="carry-over-target"
                value={targetSprintId}
                disabled={value !== "sprint"}
                onChange={(event) => onTargetChange(event.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <option value="">{t("targetSprintPlaceholder")}</option>
                {targetSprints.map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <span className="block text-xs text-muted-foreground">{t("noTargetSprint")}</span>
          )}
        </span>
      </label>
    </fieldset>
  );
}

export { CarryOverChoice };
