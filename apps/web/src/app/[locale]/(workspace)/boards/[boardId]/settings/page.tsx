import { getTranslations } from "next-intl/server";

import { BoardSettingsView } from "@/components/workspace/board-settings-view";

export async function generateMetadata() {
  const t = await getTranslations("BoardSettings");

  return {
    title: t("metaTitle"),
  };
}

export default async function BoardSettingsPage({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const { boardId } = await params;

  return <BoardSettingsView boardId={boardId} />;
}
