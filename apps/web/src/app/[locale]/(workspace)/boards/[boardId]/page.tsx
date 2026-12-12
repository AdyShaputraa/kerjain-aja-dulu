import { getTranslations } from "next-intl/server";

import { BoardView } from "@/components/workspace/board-view";
import { parseBoardFilters } from "@/lib/board/filters";

export async function generateMetadata() {
  const t = await getTranslations("BoardPage");

  return {
    title: t("metaTitle"),
  };
}

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { boardId } = await params;
  const query = await searchParams;
  const paramsForFilters = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    for (const entry of Array.isArray(value) ? value : value ? [value] : []) {
      paramsForFilters.append(key, entry);
    }
  }

  return <BoardView boardId={boardId} initialFilters={parseBoardFilters(paramsForFilters)} />;
}
