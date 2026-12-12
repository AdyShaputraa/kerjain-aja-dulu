"use client";

import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/language-switcher";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { CommandPalette } from "@/components/search/command-palette";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

import { UserMenu } from "./user-menu";

interface TopbarProps {
  collapsed: boolean;
  mobileNavOpen: boolean;
  onToggleSidebar: () => void;
  onOpenMobileNav: () => void;
}

function Topbar({ collapsed, mobileNavOpen, onToggleSidebar, onOpenMobileNav }: TopbarProps) {
  const t = useTranslations("AppShell");

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/80 px-4 backdrop-blur sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="size-11 lg:hidden"
        aria-label={t("openNav")}
        aria-haspopup="dialog"
        aria-expanded={mobileNavOpen}
        aria-controls="mobile-navigation"
        onClick={onOpenMobileNav}
      >
        <Menu aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="hidden size-11 lg:inline-flex"
        aria-label={collapsed ? t("expandSidebar") : t("collapseSidebar")}
        aria-expanded={!collapsed}
        aria-controls="app-sidebar"
        onClick={onToggleSidebar}
      >
        {collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
      </Button>

      <div className="ml-1 min-w-0">
        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {t("workspaceLabel")}
        </p>
        <p className="truncate text-sm font-semibold">{t("workspaceName")}</p>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <CommandPalette />
        <NotificationBell />
        <LanguageSwitcher />
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}

export { Topbar };
