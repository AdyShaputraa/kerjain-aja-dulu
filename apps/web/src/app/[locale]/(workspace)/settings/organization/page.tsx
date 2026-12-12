import { getTranslations } from "next-intl/server";

import { OrganizationSettings } from "@/components/settings/organization-settings";

export async function generateMetadata() {
  const t = await getTranslations("Settings");

  return { title: t("meta.organization") };
}

export default function SettingsOrganizationPage() {
  return <OrganizationSettings />;
}
