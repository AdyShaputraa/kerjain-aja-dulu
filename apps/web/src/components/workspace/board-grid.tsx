"use client";

import { Archive, LayoutDashboard } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import { BOARD_BACKGROUND_CLASSES } from "@/lib/workspace/use-workspace";

import { FavoriteToggle } from "./favorite-toggle";

import type { WorkspaceBoard } from "@/lib/api/workspace";

interface BoardGridProps {
  boards: WorkspaceBoard[];
  favoritePendingId?: string | null;
  onToggleFavorite: (board: WorkspaceBoard) => void;
}

function BoardGrid({ boards, favoritePendingId, onToggleFavorite }: BoardGridProps) {
  const t = useTranslations("ProjectBoards");

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {boards.map((board) => {
        const archived = board.archivedAt !== null;
        const favoriteLabel = board.isFavorite
          ? t("unfavorite", { name: board.name })
          : t("favorite", { name: board.name });

        return (
          <li key={board.id}>
            <article
              className={`flex h-full min-h-36 flex-col gap-3 rounded-lg p-4 text-white shadow-soft ${BOARD_BACKGROUND_CLASSES[board.backgroundPreset]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-md bg-white/15">
                  <LayoutDashboard className="size-4" aria-hidden="true" />
                </span>
                <FavoriteToggle
                  favorite={board.isFavorite}
                  label={favoriteLabel}
                  pending={favoritePendingId === board.id}
                  onToggle={() => onToggleFavorite(board)}
                  className="text-white hover:bg-white/15 hover:text-white"
                />
              </div>

              <div className="min-w-0 space-y-1">
                <h3 className="truncate text-base font-semibold tracking-tight">
                  <Link
                    href={`/boards/${board.id}`}
                    aria-label={t("open", { name: board.name })}
                    className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {board.name}
                  </Link>
                </h3>
                {archived ? (
                  <span className="inline-flex items-center gap-1 rounded bg-black/25 px-1.5 py-0.5 text-[11px] font-medium">
                    <Archive className="size-3" aria-hidden="true" />
                    {t("archived")}
                  </span>
                ) : null}
                <p className="line-clamp-2 min-h-10 text-sm text-white/80">
                  {board.description ?? t("noDescription")}
                </p>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

export { BoardGrid };
