"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { workspaceErrorMessage } from "@/components/workspace/workspace-errors";

import type { FormEvent } from "react";

interface AddCardFormProps {
  listId: string;
  listName: string;
  onCreate(title: string): Promise<void>;
}

function AddCardForm({ listId, listName, onCreate }: AddCardFormProps) {
  const t = useTranslations("BoardCanvas");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setTitle("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = title.trim();

    if (trimmed.length === 0) {
      setError(t("errors.cardTitleRequired"));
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
        variant="ghost"
        size="sm"
        className="w-full justify-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" />
        {t("addCard")}
      </Button>
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-2">
      <label htmlFor={`new-card-${listId}`} className="sr-only">
        {t("cardTitleLabel", { list: listName })}
      </label>
      <textarea
        id={`new-card-${listId}`}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={200}
        rows={2}
        autoFocus
        disabled={pending}
        placeholder={t("cardTitlePlaceholder")}
        className="w-full resize-none rounded-md border border-border bg-card px-3 py-2 text-sm shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
      />
      {error ? <FormAlert message={error} /> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("creatingCard") : t("createCard")}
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

export { AddCardForm };
