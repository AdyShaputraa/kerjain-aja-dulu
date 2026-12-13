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

import { workspaceErrorMessage } from "../workspace-errors";

import type { CreateSprintInput, WorkspaceSprint } from "@/lib/api/workspace";

interface SprintFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sprint?: WorkspaceSprint | null;
  onSubmit: (input: CreateSprintInput) => Promise<WorkspaceSprint>;
  onSaved?: (sprint: WorkspaceSprint) => void;
}

function toDateValue(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "";
}

function SprintFormDialog({
  open,
  onOpenChange,
  sprint,
  onSubmit,
  onSaved,
}: SprintFormDialogProps) {
  const t = useTranslations("Sprints");
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setName(sprint?.name ?? "");
    setGoal(sprint?.goal ?? "");
    setStartDate(toDateValue(sprint?.startDate));
    setEndDate(toDateValue(sprint?.endDate));
    setError(null);
    setSubmitting(false);
  }, [open, sprint?.id]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (name.trim().length === 0) {
      setError(t("validation.nameRequired"));

      return;
    }

    if (startDate.length > 0 && endDate.length > 0 && endDate < startDate) {
      setError(t("validation.dateRange"));

      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const saved = await onSubmit({
        name: name.trim(),
        goal: goal.trim().length > 0 ? goal.trim() : null,
        startDate: startDate.length > 0 ? startDate : null,
        endDate: endDate.length > 0 ? endDate : null,
      });

      onSaved?.(saved);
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
          <DialogTitle>{sprint ? t("editTitle") : t("createTitle")}</DialogTitle>
          <DialogDescription>
            {sprint ? t("editDescription") : t("createDescription")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <FormAlert message={error} /> : null}

          <div className="space-y-2">
            <label htmlFor="sprint-name" className="text-sm font-medium">
              {t("formName")}
            </label>
            <Input
              id="sprint-name"
              value={name}
              maxLength={120}
              required
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="sprint-goal" className="text-sm font-medium">
              {t("formGoal")}{" "}
              <span className="font-normal text-muted-foreground">({t("optional")})</span>
            </label>
            <textarea
              id="sprint-goal"
              value={goal}
              maxLength={2000}
              rows={3}
              onChange={(event) => setGoal(event.target.value)}
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-soft outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="sprint-start" className="text-sm font-medium">
                {t("formStartDate")}
              </label>
              <Input
                id="sprint-start"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="sprint-end" className="text-sm font-medium">
                {t("formEndDate")}
              </label>
              <Input
                id="sprint-end"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { SprintFormDialog };
