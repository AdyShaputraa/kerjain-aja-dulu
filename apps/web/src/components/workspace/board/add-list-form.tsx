"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";

import type { FormEvent } from "react";

interface AddListFormProps {
  onCreate(name: string): Promise<void>;
}

function AddListForm({ onCreate }: AddListFormProps) {
  const t = useTranslations("BoardCanvas");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setName("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();

    if (trimmed.length === 0) {
      setError(t("errors.listNameRequired"));
      return;
    }

    setPending(true);
    setError("");

    try {
      await onCreate(trimmed);
      close();
    } catch (cause) {
      setError(workspaceErrorMessage(cause, t));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-fit w-72 shrink-0 justify-start bg-card/80"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" />
        {t("addList")}
      </Button>
    );
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="w-72 shrink-0 space-y-2 rounded-lg border border-border bg-card p-3 shadow-soft"
    >
      <label htmlFor="new-list-name" className="text-sm font-medium">
        {t("listName")}
      </label>
      <Input
        id="new-list-name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={80}
        autoFocus
        disabled={pending}
        placeholder={t("listNamePlaceholder")}
      />
      {error ? <FormAlert message={error} /> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("creatingList") : t("createList")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={close}
          aria-label={t("cancel")}
          disabled={pending}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}

export { AddListForm };
