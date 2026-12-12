import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default async function HomePage() {
  const t = await getTranslations("Home");
  const shell = await getTranslations("AppShell");

  return (
    <main className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
        <p className="text-sm font-semibold tracking-tight">{shell("brand")}</p>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>
      <div className="flex flex-1 items-center justify-center p-6">
        <section className="max-w-2xl space-y-5">
          <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
            {t("eyebrow")}
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">{t("title")}</h1>
          <p className="text-lg leading-relaxed text-muted-foreground">{t("description")}</p>
          <p className="text-sm text-muted-foreground">{t("body")}</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/dashboard">
                {t("openWorkspace")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/design-system">{t("viewDesignSystem")}</Link>
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
