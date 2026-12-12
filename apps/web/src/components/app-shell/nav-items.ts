import { FolderKanban, LayoutDashboard, Settings, Users, type LucideIcon } from "lucide-react";

export type NavKey = "dashboard" | "projects" | "team" | "settings";

export interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  soon?: boolean;
}

export const primaryNav: NavItem[] = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { key: "projects", href: "/projects", icon: FolderKanban, soon: true },
  { key: "team", href: "/team", icon: Users, soon: true },
  { key: "settings", href: "/settings", icon: Settings, soon: true },
];
