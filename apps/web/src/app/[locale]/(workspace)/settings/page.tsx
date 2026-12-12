import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

export default async function SettingsIndexPage() {
  const locale = await getLocale();

  redirect({ href: "/settings/profile", locale });
}
