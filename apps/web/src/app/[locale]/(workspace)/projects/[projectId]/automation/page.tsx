import { getTranslations } from "next-intl/server";

import { AutomationView } from "@/components/workspace/automation/automation-view";

export async function generateMetadata() {
  const t = await getTranslations("Automation");

  return { title: t("meta.title") };
}

export default async function ProjectAutomationPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return <AutomationView projectId={projectId} />;
}
