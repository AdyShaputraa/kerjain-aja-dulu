import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function NotFoundPage() {
  const t = await getTranslations("NotFound");

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
        404
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{t("description")}</p>
      <Button asChild>
        <Link href="/">
          <ArrowLeft aria-hidden="true" />
          {t("backHome")}
        </Link>
      </Button>
    </main>
  );
}
