import { getTranslations } from "next-intl/server";

import { PreferenceSettings } from "@/components/settings/preference-settings";

export async function generateMetadata() {
  const t = await getTranslations("Settings");

  return { title: t("meta.preferences") };
}

export default function SettingsPreferencesPage() {
  return <PreferenceSettings />;
}
