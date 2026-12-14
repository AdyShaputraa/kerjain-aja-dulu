"use client";

import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useWorkspaceSession } from "@/lib/workspace/use-workspace";

const TABS = [
  { href: "/settings/profile", key: "profile" },
  { href: "/settings/preferences", key: "preferences" },
  { href: "/settings/notifications", key: "notifications" },
  { href: "/settings/security", key: "security" },
  { href: "/settings/privacy", key: "privacy" },
  { href: "/settings/audit", key: "audit" },
  { href: "/settings/organization", key: "organization" },
  { href: "/settings/sso", key: "sso" },
] as const;

function SettingsTabs() {
  const t = useTranslations("Settings");
  const pathname = usePathname();
  const sessionQuery = useWorkspaceSession();
  const isOwner = sessionQuery.data?.membership.role === "owner";
  const tabs = TABS.filter((tab) => tab.key !== "sso" || isOwner);

  return (
    <nav aria-label={t("tabsLabel")} className="-mx-1 overflow-x-auto">
      <ul className="flex min-w-max gap-1 px-1 pb-1">
        {tabs.map((tab) => {
          const active = pathname === tab.href;

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:h-9",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t(`tabs.${tab.key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export { SettingsTabs };
