import { getTranslations } from "next-intl/server";

import { CustomFieldsView } from "@/components/workspace/custom-fields/custom-fields-view";

export async function generateMetadata() {
  const t = await getTranslations("CustomFields");

  return {
    title: t("metaTitle"),
  };
}

export default async function ProjectCustomFieldsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return <CustomFieldsView projectId={projectId} />;
}
