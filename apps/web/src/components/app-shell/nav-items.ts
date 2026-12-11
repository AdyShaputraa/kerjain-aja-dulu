import { FolderKanban, LayoutDashboard, Settings, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  soon?: boolean;
}

export const primaryNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Proyek", href: "/projects", icon: FolderKanban, soon: true },
  { label: "Tim", href: "/team", icon: Users, soon: true },
  { label: "Pengaturan", href: "/settings", icon: Settings, soon: true },
];
