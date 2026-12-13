import { getTranslations } from "next-intl/server";

import { AuditLogView } from "@/components/settings/audit-log-view";

export async function generateMetadata() {
  const t = await getTranslations("Audit");

  return { title: t("meta.title") };
}

export default function SettingsAuditPage() {
  return <AuditLogView />;
}
