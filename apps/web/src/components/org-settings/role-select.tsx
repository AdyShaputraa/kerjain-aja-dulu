"use client";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { TeamRole } from "@/lib/api/team";

interface RoleSelectProps {
  id?: string;
  value: TeamRole;
  options: TeamRole[];
  disabled?: boolean;
  label: string;
  title?: string;
  onChange: (role: TeamRole) => void;
}

function RoleSelect({ id, value, options, disabled, label, title, onChange }: RoleSelectProps) {
  const t = useTranslations("Team");

  return (
    <select
      id={id}
      aria-label={label}
      title={title}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as TeamRole)}
      className={cn(
        "h-9 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground shadow-sm outline-none transition-colors duration-200 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 sm:w-32",
      )}
    >
      {options.map((role) => (
        <option key={role} value={role}>
          {t(`roles.${role}`)}
        </option>
      ))}
    </select>
  );
}

export { RoleSelect };
