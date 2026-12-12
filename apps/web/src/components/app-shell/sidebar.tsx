"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";
import { Link, usePathname } from "@/i18n/navigation";

import { primaryNav } from "./nav-items";

interface SidebarProps {
  collapsed?: boolean;
  mobile?: boolean;
  onNavigate?: () => void;
}

function Sidebar({ collapsed = false, mobile = false, onNavigate }: SidebarProps) {
  const t = useTranslations("AppShell");
  const pathname = usePathname();
  const showLabels = mobile || !collapsed;

  return (
    <aside
      id={mobile ? undefined : "app-sidebar"}
      aria-label={mobile ? t("sidebarLabelMobile") : t("sidebarLabel")}
      className={cn(
        "flex flex-col bg-card",
        mobile
          ? "h-full w-full"
          : "fixed inset-y-0 left-0 z-40 hidden border-r border-border transition-[width] duration-200 lg:flex",
        !mobile && (collapsed ? "w-20" : "w-64"),
      )}
    >
      <div
        className={cn(
          "flex h-16 shrink-0 items-center gap-3 border-b border-border px-4",
          mobile && "pr-12",
          !showLabels && "justify-center px-2",
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label={t("brand")}
          className="flex min-w-0 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
            K
          </span>
          {showLabels ? (
            <span className="truncate text-sm font-semibold tracking-tight">{t("brand")}</span>
          ) : null}
        </Link>
      </div>

      <nav aria-label={mobile ? t("navLabelMobile") : t("navLabel")} className="flex-1 p-3">
        <ul className="space-y-1">
          {primaryNav.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            const label = t(`nav.${item.key}`);
            const content = (
              <>
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {showLabels ? <span className="truncate">{label}</span> : null}
                {item.soon && showLabels ? (
                  <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {t("soon")}
                  </span>
                ) : null}
              </>
            );

            return (
              <li key={item.href}>
                {item.soon ? (
                  <span
                    aria-disabled="true"
                    title={t("soonTitle", { label })}
                    className={cn(
                      "flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground opacity-70",
                      !showLabels && "justify-center px-2",
                    )}
                  >
                    {content}
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    aria-label={showLabels ? undefined : label}
                    title={showLabels ? undefined : label}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      !showLabels && "justify-center px-2",
                    )}
                  >
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto border-t border-border p-3">
        {showLabels ? (
          <div className="rounded-md bg-muted px-3 py-2">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {t("organization")}
            </p>
            <p className="truncate text-sm font-medium">{t("organizationName")}</p>
          </div>
        ) : (
          <div
            className="mx-auto grid size-9 place-items-center rounded-md bg-muted text-xs font-semibold text-muted-foreground"
            aria-label={`${t("organization")}: ${t("organizationName")}`}
            title={t("organizationName")}
          >
            {t("organizationInitials")}
          </div>
        )}
      </div>
    </aside>
  );
}

export { Sidebar };
