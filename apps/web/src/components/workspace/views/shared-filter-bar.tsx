"use client";

import { Filter, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { CustomFieldFilter } from "@/components/workspace/filters/custom-field-filter";
import { BOARD_FILTER_DUE_VALUES } from "@/lib/board/filters";
import { cn } from "@/lib/utils";
import {
  hasActiveViewFilters,
  setViewCustomFilter,
  setViewDueFilter,
  setViewSingleFilter,
  sortedCustomFilters,
  type ViewFilters,
} from "@/lib/views/filters";

import type {
  ProjectAccessMember,
  ViewDue,
  WorkspaceCustomField,
  WorkspaceLabel,
} from "@/lib/api/workspace";

interface SharedViewFilterBarProps {
  filters: ViewFilters;
  members: ProjectAccessMember[];
  labels: WorkspaceLabel[];
  customFields: WorkspaceCustomField[];
  isFiltering: boolean;
  onChange: (filters: ViewFilters) => void;
  onClear: () => void;
}

const selectClass =
  "h-11 min-w-0 rounded-md border border-input bg-card px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9";

function memberLabel(member: ProjectAccessMember): string {
  return member.name ?? member.email;
}

function SharedViewFilterBar({
  filters,
  members,
  labels,
  customFields,
  isFiltering,
  onChange,
  onClear,
}: SharedViewFilterBarProps) {
  const t = useTranslations("ViewFilters");
  const assignee = filters.assignee[0] ?? "";
  const label = filters.label[0] ?? "";
  const due = filters.due ?? "";
  const active = hasActiveViewFilters(filters);
  const selectedMember = members.find((member) => member.userId === assignee);
  const selectedLabel = labels.find((entry) => entry.id === label);

  return (
    <section
      aria-label={t("label")}
      className="sticky top-16 z-20 space-y-2 rounded-lg border border-border bg-background/90 p-3 backdrop-blur"
    >
      <div className="flex flex-wrap items-end gap-2">
        <span className="hidden items-center gap-1.5 pb-2 text-xs font-medium text-muted-foreground sm:flex">
          <Filter className="size-3.5" aria-hidden="true" />
          {t("label")}
        </span>

        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">
          {t("assignee")}
          <select
            className={cn(selectClass, "max-w-48")}
            value={assignee}
            onChange={(event) =>
              onChange(setViewSingleFilter(filters, "assignee", event.target.value || null))
            }
          >
            <option value="">{t("allAssignees")}</option>
            {members.map((member) => (
              <option key={member.userId} value={member.userId}>
                {memberLabel(member)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">
          {t("labelFilter")}
          <select
            className={cn(selectClass, "max-w-48")}
            value={label}
            onChange={(event) =>
              onChange(setViewSingleFilter(filters, "label", event.target.value || null))
            }
          >
            <option value="">{t("allLabels")}</option>
            {labels.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-0 flex-col gap-1 text-xs font-medium">
          {t("due")}
          <select
            className={cn(selectClass, "max-w-44")}
            value={due}
            onChange={(event) =>
              onChange(
                setViewDueFilter(
                  filters,
                  event.target.value ? (event.target.value as ViewDue) : null,
                ),
              )
            }
          >
            <option value="">{t("anyDue")}</option>
            {BOARD_FILTER_DUE_VALUES.map((value) => (
              <option key={value} value={value}>
                {t(`dueOptions.${value}`)}
              </option>
            ))}
          </select>
        </label>

        {active ? (
          <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={onClear}>
            <X aria-hidden="true" />
            {t("clearAll")}
          </Button>
        ) : null}

        <span role="status" aria-live="polite" className="pb-2 text-xs text-muted-foreground">
          {isFiltering ? t("filtering") : ""}
        </span>
      </div>

      {customFields.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2 border-t border-border pt-2">
          <span className="pb-2 text-xs font-medium text-muted-foreground">
            {t("customFieldsHeading")}
          </span>
          {customFields.map((field) => (
            <CustomFieldFilter
              key={field.id}
              field={field}
              value={filters.custom[field.key] ?? ""}
              onChange={(value) => onChange(setViewCustomFilter(filters, field.key, value))}
            />
          ))}
        </div>
      ) : null}

      {active ? (
        <ul className="flex flex-wrap items-center gap-1.5" aria-label={t("activeFilters")}>
          {assignee ? (
            <li>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={t("removeFilter", {
                  name: selectedMember ? memberLabel(selectedMember) : t("assignee"),
                })}
                onClick={() => onChange(setViewSingleFilter(filters, "assignee", null))}
              >
                {t("assigneeChip", {
                  name: selectedMember ? memberLabel(selectedMember) : t("assignee"),
                })}
                <X aria-hidden="true" />
              </Button>
            </li>
          ) : null}
          {label ? (
            <li>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={t("removeFilter", { name: selectedLabel?.name ?? t("labelFilter") })}
                onClick={() => onChange(setViewSingleFilter(filters, "label", null))}
              >
                {t("labelChip", { name: selectedLabel?.name ?? t("labelFilter") })}
                <X aria-hidden="true" />
              </Button>
            </li>
          ) : null}
          {due ? (
            <li>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={t("removeFilter", { name: t(`dueOptions.${due}`) })}
                onClick={() => onChange(setViewDueFilter(filters, null))}
              >
                {t("dueChip", { name: t(`dueOptions.${due}`) })}
                <X aria-hidden="true" />
              </Button>
            </li>
          ) : null}
          {sortedCustomFilters(filters.custom).map(([key, value]) => {
            const field = customFields.find((entry) => entry.key === key);
            const name = field?.name ?? key;

            return (
              <li key={`custom:${key}`}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={t("removeFilter", { name: `${name}: ${value}` })}
                  onClick={() => onChange(setViewCustomFilter(filters, key, null))}
                >
                  {t("customFieldChip", { name, value })}
                  <X aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

export { SharedViewFilterBar };
