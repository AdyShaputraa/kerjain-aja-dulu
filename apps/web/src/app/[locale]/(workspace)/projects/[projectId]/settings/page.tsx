import { getTranslations } from "next-intl/server";

import { ProjectSettingsView } from "@/components/workspace/project-settings-view";

export async function generateMetadata() {
  const t = await getTranslations("ProjectSettings");

  return {
    title: t("metaTitle"),
  };
}

export default async function ProjectSettingsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return <ProjectSettingsView projectId={projectId} />;
}
