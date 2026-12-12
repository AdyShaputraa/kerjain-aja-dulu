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
import { BOARD_BACKGROUND_CLASSES } from "@/lib/workspace/use-workspace";

import { workspaceErrorMessage } from "./workspace-errors";

import type { BoardBackgroundPreset, CreateBoardInput, WorkspaceBoard } from "@/lib/api/workspace";

interface CreateBoardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: CreateBoardInput) => Promise<WorkspaceBoard>;
  onCreated?: (board: WorkspaceBoard) => void;
}

const PRESETS: BoardBackgroundPreset[] = ["ocean", "sunset", "forest", "plum", "slate", "sand"];

function CreateBoardDialog({ open, onOpenChange, onCreate, onCreated }: CreateBoardDialogProps) {
  const t = useTranslations("ProjectBoards");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [backgroundPreset, setBackgroundPreset] = useState<BoardBackgroundPreset>("ocean");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function reset(): void {
    setName("");
    setDescription("");
    setBackgroundPreset("ocean");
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
      const board = await onCreate({
        name: name.trim(),
        backgroundPreset,
        ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      });

      onCreated?.(board);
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
            <label htmlFor="board-name" className="text-sm font-medium">
              {t("name")}
            </label>
            <Input
              id="board-name"
              value={name}
              maxLength={100}
              required
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="board-background" className="text-sm font-medium">
              {t("background")}
            </label>
            <select
              id="board-background"
              value={backgroundPreset}
              onChange={(event) => setBackgroundPreset(event.target.value as BoardBackgroundPreset)}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-soft outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {t(`backgroundPresets.${preset}`)}
                </option>
              ))}
            </select>
            <div
              aria-hidden="true"
              className={`h-10 rounded-md ${BOARD_BACKGROUND_CLASSES[backgroundPreset]}`}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="board-description" className="text-sm font-medium">
              {t("descriptionField")}{" "}
              <span className="font-normal text-muted-foreground">({t("optional")})</span>
            </label>
            <textarea
              id="board-description"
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

export { CreateBoardDialog };
