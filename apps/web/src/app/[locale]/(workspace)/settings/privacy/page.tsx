import { getTranslations } from "next-intl/server";

import { PrivacySettings } from "@/components/settings/privacy-settings";

export async function generateMetadata() {
  const t = await getTranslations("Privacy");

  return { title: t("meta.title") };
}

export default function SettingsPrivacyPage() {
  return <PrivacySettings />;
}
