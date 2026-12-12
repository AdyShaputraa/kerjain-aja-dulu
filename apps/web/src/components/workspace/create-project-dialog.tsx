"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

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

import { workspaceErrorMessage } from "./workspace-errors";

import type { CreateProjectInput, WorkspaceProject } from "@/lib/api/workspace";

interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: CreateProjectInput) => Promise<WorkspaceProject>;
  onCreated?: (project: WorkspaceProject) => void;
}

function CreateProjectDialog({
  open,
  onOpenChange,
  onCreate,
  onCreated,
}: CreateProjectDialogProps) {
  const t = useTranslations("Projects");
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reset(): void {
    setName("");
    setKey("");
    setDescription("");
    setError(null);
    setSubmitting(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submitting) {
      return;
    }

    if (name.trim().length === 0) {
      setError(t("errors.VALIDATION_ERROR"));

      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const project = await onCreate({
        name: name.trim(),
        key: key.trim(),
        ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      });

      onCreated?.(project);
      reset();
      onOpenChange(false);
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          reset();
        }

        onOpenChange(nextOpen);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("createTitle")}</DialogTitle>
          <DialogDescription>{t("createDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          {error ? <FormAlert message={error} /> : null}

          <div className="space-y-2">
            <label htmlFor="project-name" className="text-sm font-medium">
              {t("name")}
            </label>
            <Input
              id="project-name"
              value={name}
              maxLength={100}
              required
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="project-key" className="text-sm font-medium">
              {t("key")}
            </label>
            <Input
              id="project-key"
              value={key}
              minLength={2}
              maxLength={10}
              required
              autoComplete="off"
              aria-describedby="project-key-hint"
              className="uppercase"
              onChange={(event) => setKey(event.target.value.toUpperCase())}
            />
            <p id="project-key-hint" className="text-xs text-muted-foreground">
              {t("keyHint")}
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="project-description" className="text-sm font-medium">
              {t("descriptionField")}{" "}
              <span className="font-normal text-muted-foreground">({t("optional")})</span>
            </label>
            <textarea
              id="project-description"
              value={description}
              maxLength={1000}
              rows={3}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-soft outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? t("submitting") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CreateProjectDialog };
