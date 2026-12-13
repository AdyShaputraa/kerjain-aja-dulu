import { getTranslations } from "next-intl/server";

import { SecuritySettings } from "@/components/settings/security-settings";

export async function generateMetadata() {
  const t = await getTranslations("Security");

  return { title: t("meta.title") };
}

export default function SettingsSecurityPage() {
  return <SecuritySettings />;
}
