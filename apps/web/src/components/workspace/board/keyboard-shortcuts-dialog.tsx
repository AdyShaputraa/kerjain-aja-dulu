"use client";

import { Keyboard } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function KeyboardShortcutsDialog() {
  const t = useTranslations("BoardCanvas");
  const shortcuts = [
    { keys: "Tab", description: t("shortcuts.tab") },
    { keys: "↑ ↓", description: t("shortcuts.vertical") },
    { keys: "← →", description: t("shortcuts.horizontal") },
    { keys: "M", description: t("shortcuts.move") },
    { keys: "Space", description: t("shortcuts.drag") },
    { keys: "Enter", description: t("shortcuts.confirm") },
    { keys: "Esc", description: t("shortcuts.cancel") },
  ];

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Keyboard aria-hidden="true" />
          {t("shortcutsButton")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("shortcutsTitle")}</DialogTitle>
          <DialogDescription>{t("shortcutsDescription")}</DialogDescription>
        </DialogHeader>
        <dl className="space-y-2">
          {shortcuts.map((shortcut) => (
            <div key={shortcut.keys} className="flex items-center justify-between gap-4">
              <dt className="text-sm text-muted-foreground">{shortcut.description}</dt>
              <dd>
                <kbd className="rounded-sm border border-border bg-muted px-2 py-0.5 font-mono text-xs">
                  {shortcut.keys}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

export { KeyboardShortcutsDialog };
