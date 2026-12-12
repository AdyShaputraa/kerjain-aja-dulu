import { getTranslations } from "next-intl/server";

import { BoardView } from "@/components/workspace/board-view";

export async function generateMetadata() {
  const t = await getTranslations("BoardPage");

  return {
    title: t("metaTitle"),
  };
}

export default async function BoardPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;

  return <BoardView boardId={boardId} />;
}
