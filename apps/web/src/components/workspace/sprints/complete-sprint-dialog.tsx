"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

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

import { workspaceErrorMessage } from "../workspace-errors";
import { CarryOverChoice } from "./carry-over-choice";

import type {
  CompleteSprintInput,
  SprintCarryOverTarget,
  WorkspaceSprint,
} from "@/lib/api/workspace";

interface CompleteSprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sprint: WorkspaceSprint;
  incompleteCount: number;
  targetSprints: WorkspaceSprint[];
  onComplete: (input: CompleteSprintInput) => Promise<WorkspaceSprint>;
  onCompleted?: (sprint: WorkspaceSprint) => void;
}

function CompleteSprintDialog({
  open,
  onOpenChange,
  sprint,
  incompleteCount,
  targetSprints,
  onComplete,
  onCompleted,
}: CompleteSprintDialogProps) {
  const t = useTranslations("Sprints");
  const options = useMemo(
    () => targetSprints.filter((entry) => entry.id !== sprint.id && entry.status !== "completed"),
    [sprint.id, targetSprints],
  );
  const [carryOver, setCarryOver] = useState<SprintCarryOverTarget>("backlog");
  const [targetSprintId, setTargetSprintId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setCarryOver("backlog");
    setTargetSprintId(options[0]?.id ?? "");
    setError(null);
    setSubmitting(false);
  }, [open, sprint.id, options]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (carryOver === "sprint" && targetSprintId.length === 0) {
      setError(t("validation.targetSprintRequired"));

      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const completed = await onComplete({
        carryOver,
        ...(carryOver === "sprint" ? { carryOverSprintId: targetSprintId } : {}),
      });

      onCompleted?.(completed);
      onOpenChange(false);
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("completeTitle", { name: sprint.name })}</DialogTitle>
          <DialogDescription>{t("completeDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <FormAlert message={error} /> : null}

          <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
            {t("carryOverSummary", { count: incompleteCount })}
          </p>

          <CarryOverChoice
            value={carryOver}
            onChange={setCarryOver}
            targetSprintId={targetSprintId}
            onTargetChange={setTargetSprintId}
            targetSprints={options}
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t("completing") : t("completeConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CompleteSprintDialog };
