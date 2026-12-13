"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { CardType } from "@/lib/api/workspace";

const TYPE_STYLES: Record<CardType, string> = {
  task: "border-primary/40 bg-primary/10 text-primary",
  bug: "border-danger/40 bg-danger/10 text-danger",
  story: "border-accent-foreground/30 bg-accent text-accent-foreground",
};

export function CardTypeBadge({
  type,
  className,
}: {
  type: CardType | undefined;
  className?: string;
}) {
  const t = useTranslations("Sprints");
  const value = type ?? "task";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
        TYPE_STYLES[value],
        className,
      )}
    >
      {t(`cardTypes.${value}`)}
    </span>
  );
}
