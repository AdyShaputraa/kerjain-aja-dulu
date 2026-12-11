"use client";

import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";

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
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/80 px-4 backdrop-blur sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Buka navigasi"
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
        className="hidden lg:inline-flex"
        aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
        aria-expanded={!collapsed}
        aria-controls="app-sidebar"
        onClick={onToggleSidebar}
      >
        {collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
      </Button>

      <div className="ml-1 min-w-0">
        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          Ruang kerja
        </p>
        <p className="truncate text-sm font-semibold">Kerjain Aja Dulu</p>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}

export { Topbar };
