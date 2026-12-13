import { getTranslations } from "next-intl/server";

import { ReportsView } from "@/components/workspace/reports/reports-view";

export async function generateMetadata() {
  const t = await getTranslations("Reports");

  return { title: t("meta.title") };
}

export default function ReportsPage() {
  return <ReportsView />;
}
