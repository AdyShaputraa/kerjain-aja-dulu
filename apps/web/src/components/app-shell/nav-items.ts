import {
  BarChart3,
  FolderKanban,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavKey = "dashboard" | "projects" | "reports" | "team" | "settings";

export interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
  soon?: boolean;
}

export const primaryNav: NavItem[] = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { key: "projects", href: "/projects", icon: FolderKanban },
  { key: "reports", href: "/reports", icon: BarChart3 },
  { key: "team", href: "/team", icon: Users },
  { key: "settings", href: "/settings/profile", icon: Settings },
];
