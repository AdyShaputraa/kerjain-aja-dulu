"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type { SsoMappedRole, SsoRole, SsoRoleRule } from "@/lib/api/sso";

interface RoleMappingTableProps {
  rules: SsoRoleRule[];
  onChange: (rules: SsoRoleRule[]) => void;
  defaultRole: SsoMappedRole | "";
  onDefaultRoleChange: (role: SsoMappedRole | "") => void;
  disabled?: boolean;
}

const ROLES: SsoRole[] = ["owner", "admin", "member", "viewer"];
const DEFAULT_ROLES: SsoMappedRole[] = ["admin", "member", "viewer"];

function RoleMappingTable({
  rules,
  onChange,
  defaultRole,
  onDefaultRoleChange,
  disabled = false,
}: RoleMappingTableProps) {
  const t = useTranslations("Settings.sso");
  const tRoles = useTranslations("Settings.roles");

  function updateRule(index: number, patch: Partial<SsoRoleRule>): void {
    onChange(rules.map((rule, candidate) => (candidate === index ? { ...rule, ...patch } : rule)));
  }

  return (
    <section className="space-y-3" aria-labelledby="sso-role-mapping-heading">
      <div>
        <h3 id="sso-role-mapping-heading" className="text-sm font-semibold">
          {t("roleMapping")}
        </h3>
        <p className="text-xs text-muted-foreground">{t("roleMappingDescription")}</p>
      </div>

      {rules.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
          {t("noRules")}
        </p>
      ) : (
        <ul className="space-y-2">
          {rules.map((rule, index) => (
            <li
              key={`${index}-${rule.value}`}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1">
                <label htmlFor={`sso-rule-value-${index}`} className="text-xs font-medium">
                  {t("mappingValue")}
                </label>
                <Input
                  id={`sso-rule-value-${index}`}
                  value={rule.value}
                  disabled={disabled}
                  placeholder={t("mappingValuePlaceholder")}
                  onChange={(event) => updateRule(index, { value: event.target.value })}
                />
              </div>
              <div className="space-y-1 sm:w-44">
                <label htmlFor={`sso-rule-role-${index}`} className="text-xs font-medium">
                  {t("mappingRole")}
                </label>
                <select
                  id={`sso-rule-role-${index}`}
                  value={rule.role}
                  disabled={disabled}
                  onChange={(event) => updateRule(index, { role: event.target.value as SsoRole })}
                  className="h-11 w-full rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {tRoles(role)}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={t("removeRule", { value: rule.value || index + 1 })}
                onClick={() => onChange(rules.filter((_, candidate) => candidate !== index))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange([...rules, { value: "", role: "member" }])}
        >
          <Plus aria-hidden="true" />
          {t("addRule")}
        </Button>
        <div className="space-y-1">
          <label htmlFor="sso-default-role" className="text-xs font-medium">
            {t("defaultRole")}
          </label>
          <select
            id="sso-default-role"
            value={defaultRole}
            disabled={disabled}
            onChange={(event) => onDefaultRoleChange(event.target.value as SsoMappedRole | "")}
            className="h-11 w-48 rounded-md border border-input bg-card px-1.5 text-sm focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <option value="">{t("defaultRoleOrganization")}</option>
            {DEFAULT_ROLES.map((role) => (
              <option key={role} value={role}>
                {tRoles(role)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("ownerRuleHint")}</p>
    </section>
  );
}

export { RoleMappingTable };
