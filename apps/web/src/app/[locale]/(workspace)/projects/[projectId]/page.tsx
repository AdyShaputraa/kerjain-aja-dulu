import { getTranslations } from "next-intl/server";

import { ProjectBoardsView } from "@/components/workspace/project-boards-view";

export async function generateMetadata() {
  const t = await getTranslations("ProjectBoards");

  return {
    title: t("metaTitle"),
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;

  return <ProjectBoardsView projectId={projectId} />;
}
