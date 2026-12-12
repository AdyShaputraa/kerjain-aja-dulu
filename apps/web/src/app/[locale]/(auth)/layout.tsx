import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Link } from "@/i18n/navigation";
import { APP_NAME } from "@kad/shared";

export default async function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  const t = await getTranslations("Auth");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid size-8 place-items-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            K
          </span>
          {APP_NAME}
        </Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
        <div className="w-full max-w-md space-y-4">
          <p className="text-center text-sm text-muted-foreground">{t("tagline")}</p>
          {children}
          <p className="text-center text-xs text-muted-foreground">
            <Link href="/" className="font-medium hover:underline">
              {t("common.backHome")}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
