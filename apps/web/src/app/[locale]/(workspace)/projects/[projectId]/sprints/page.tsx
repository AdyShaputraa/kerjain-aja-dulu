import { getTranslations } from "next-intl/server";

import { SprintPlanningView } from "@/components/workspace/sprints/sprint-planning-view";

export async function generateMetadata() {
  const t = await getTranslations("Sprints");

  return {
    title: t("metaTitle"),
  };
}

export default async function ProjectSprintsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return <SprintPlanningView projectId={projectId} />;
}
