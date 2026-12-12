import { getTranslations } from "next-intl/server";

import { ProfileSettings } from "@/components/settings/profile-settings";

export async function generateMetadata() {
  const t = await getTranslations("Settings");

  return { title: t("meta.profile") };
}

export default function SettingsProfilePage() {
  return <ProfileSettings />;
}
