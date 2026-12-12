import { getTranslations } from "next-intl/server";

import { LoadingState } from "@/components/states";

export default async function SettingsLoading() {
  const t = await getTranslations("Settings");

  return (
    <div className="max-w-3xl">
      <LoadingState label={t("loading")} rows={6} />
    </div>
  );
}
