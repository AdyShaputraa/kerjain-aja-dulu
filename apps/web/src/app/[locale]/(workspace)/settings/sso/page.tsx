import { getTranslations } from "next-intl/server";

import { SsoSettingsForm } from "@/components/settings/sso-settings-form";

export async function generateMetadata() {
  const t = await getTranslations("Settings");

  return { title: t("meta.sso") };
}

export default function SettingsSsoPage() {
  return <SsoSettingsForm />;
}
