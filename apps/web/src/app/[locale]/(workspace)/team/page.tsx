import { getTranslations } from "next-intl/server";

import { TeamSettings } from "@/components/org-settings/team-settings";

export async function generateMetadata() {
  const t = await getTranslations("Team");

  return {
    title: t("title"),
  };
}

export default function TeamPage() {
  return <TeamSettings />;
}
