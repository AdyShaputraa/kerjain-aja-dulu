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

import type { StartSprintInput, WorkspaceSprint } from "@/lib/api/workspace";

interface StartSprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sprint: WorkspaceSprint;
  onStart: (input: StartSprintInput) => Promise<WorkspaceSprint>;
  onStarted?: (sprint: WorkspaceSprint) => void;
}

function toDateValue(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "";
}

function StartSprintDialog({
  open,
  onOpenChange,
  sprint,
  onStart,
  onStarted,
}: StartSprintDialogProps) {
  const t = useTranslations("Sprints");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setStartDate(toDateValue(sprint.startDate));
    setEndDate(toDateValue(sprint.endDate));
    setError(null);
    setSubmitting(false);
  }, [open, sprint.id, sprint.startDate, sprint.endDate]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (startDate.length > 0 && endDate.length > 0 && endDate < startDate) {
      setError(t("validation.dateRange"));

      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const started = await onStart({
        startDate: startDate.length > 0 ? startDate : null,
        endDate: endDate.length > 0 ? endDate : null,
      });

      onStarted?.(started);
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
          <DialogTitle>{t("startTitle", { name: sprint.name })}</DialogTitle>
          <DialogDescription>{t("startDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <FormAlert message={error} /> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="start-sprint-date" className="text-sm font-medium">
                {t("formStartDate")}
              </label>
              <Input
                id="start-sprint-date"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="start-sprint-end" className="text-sm font-medium">
                {t("formEndDate")}
              </label>
              <Input
                id="start-sprint-end"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">{t("startHint")}</p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t("starting") : t("startConfirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { StartSprintDialog };
