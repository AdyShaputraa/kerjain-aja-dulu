import { getTranslations } from "next-intl/server";

import { NotificationPreferencesSettings } from "@/components/settings/notification-preferences-settings";

export async function generateMetadata() {
  const t = await getTranslations("Settings");

  return { title: t("meta.notifications") };
}

export default function SettingsNotificationsPage() {
  return <NotificationPreferencesSettings />;
}
