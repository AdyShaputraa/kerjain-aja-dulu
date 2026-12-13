"use client";

import { useTranslations } from "next-intl";

import type { TeamMember } from "@/lib/api/team";

export const AUDIT_ACTION_OPTIONS = [
  "auth.2fa.enabled",
  "auth.2fa.disabled",
  "auth.2fa.recovery_codes_regenerated",
  "membership.role_changed",
  "membership.removed",
  "invitation.created",
  "invitation.revoked",
  "project.deleted",
  "privacy.export_requested",
  "privacy.deletion_requested",
  "privacy.deletion_cancelled",
  "privacy.account_deleted",
  "privacy.retention_updated",
  "privacy.cleanup_completed",
  "automation_rule.created",
  "automation_rule.updated",
  "automation_rule.deleted",
] as const;

interface AuditFiltersValue {
  actor: string;
  action: string;
  from: string;
  to: string;
}

function AuditFilters({
  value,
  members,
  onChange,
}: {
  value: AuditFiltersValue;
  members: TeamMember[];
  onChange: (value: AuditFiltersValue) => void;
}) {
  const t = useTranslations("Audit");

  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1">
        <label htmlFor="audit-actor" className="text-sm font-medium">
          {t("filters.actor")}
        </label>
        <select
          id="audit-actor"
          value={value.actor}
          onChange={(event) => onChange({ ...value, actor: event.target.value })}
          className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm"
        >
          <option value="">{t("filters.allActors")}</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.name ?? member.email}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor="audit-action" className="text-sm font-medium">
          {t("filters.action")}
        </label>
        <select
          id="audit-action"
          value={value.action}
          onChange={(event) => onChange({ ...value, action: event.target.value })}
          className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm"
        >
          <option value="">{t("filters.allActions")}</option>
          {AUDIT_ACTION_OPTIONS.map((action) => (
            <option key={action} value={action}>
              {action}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label htmlFor="audit-from" className="text-sm font-medium">
          {t("filters.from")}
        </label>
        <input
          id="audit-from"
          type="date"
          value={value.from}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
          className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="audit-to" className="text-sm font-medium">
          {t("filters.to")}
        </label>
        <input
          id="audit-to"
          type="date"
          value={value.to}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
          className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm"
        />
      </div>
    </div>
  );
}

export { AuditFilters };
export type { AuditFiltersValue };
