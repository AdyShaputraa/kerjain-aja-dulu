import { getTranslations } from "next-intl/server";

import { ProjectsView } from "@/components/workspace/projects-view";

export async function generateMetadata() {
  const t = await getTranslations("Projects");

  return {
    title: t("title"),
  };
}

export default function ProjectsPage() {
  return <ProjectsView />;
}
