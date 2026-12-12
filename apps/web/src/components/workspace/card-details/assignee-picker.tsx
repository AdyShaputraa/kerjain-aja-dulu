"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";

import type { CardAssignee, ProjectAccessMember } from "@/lib/api/workspace";

interface AssigneePickerProps {
  members: ProjectAccessMember[];
  selected: CardAssignee[];
  readOnly: boolean;
  pending: boolean;
  onChange(userIds: string[]): void;
}

function displayName(member: { name: string | null; email: string }): string {
  return member.name?.trim() || member.email;
}

function initials(name: string): string {
  const parts = name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2);

  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function AssigneePicker({
  members,
  selected,
  readOnly,
  pending,
  onChange,
}: AssigneePickerProps) {
  const t = useTranslations("CardDetail");
  const searchId = useId();
  const [search, setSearch] = useState("");
  const selectedIds = new Set(selected.map((assignee) => assignee.userId));
  const query = search.trim().toLowerCase();
  const filtered = members.filter((member) => {
    if (query.length === 0) {
      return true;
    }

    return `${member.name ?? ""} ${member.email}`.toLowerCase().includes(query);
  });

  function toggle(userId: string): void {
    const next = new Set(selectedIds);

    if (next.has(userId)) {
      next.delete(userId);
    } else {
      next.add(userId);
    }

    onChange([...next]);
  }

  return (
    <div className="space-y-3">
      {selected.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("assigneesEmpty")}</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label={t("assigneesSelectedLabel")}>
          {selected.map((assignee) => (
            <li
              key={assignee.userId}
              className="flex items-center gap-1.5 rounded-full border border-border bg-muted/40 py-0.5 pr-1 pl-0.5"
            >
              <span
                aria-hidden="true"
                className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground"
              >
                {initials(displayName(assignee))}
              </span>
              <span className="max-w-32 truncate text-xs font-medium">{displayName(assignee)}</span>
              {!readOnly ? (
                <button
                  type="button"
                  onClick={() => toggle(assignee.userId)}
                  disabled={pending}
                  aria-label={t("removeAssignee", { name: displayName(assignee) })}
                  className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {selected.length > 0 && !readOnly ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground"
          onClick={() => onChange([])}
          disabled={pending}
        >
          {t("clearAssignees")}
        </Button>
      ) : null}

      {readOnly ? null : (
        <>
          <div>
            <label htmlFor={searchId} className="text-xs font-medium text-muted-foreground">
              {t("assigneesSearch")}
            </label>
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("assigneesSearchPlaceholder")}
              className="mt-1 flex h-8 w-full rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </div>

          {members.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("assigneesNoMembers")}</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("assigneesNoneFound")}</p>
          ) : (
            <ul className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {filtered.map((member) => {
                const id = `assignee-${member.userId}`;

                return (
                  <li key={member.userId}>
                    <label
                      htmlFor={id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs hover:bg-muted"
                    >
                      <input
                        id={id}
                        type="checkbox"
                        checked={selectedIds.has(member.userId)}
                        disabled={pending}
                        onChange={() => toggle(member.userId)}
                        className="size-3.5 rounded border-input accent-primary"
                      />
                      <span className="min-w-0 flex-1 truncate">{displayName(member)}</span>
                      <span className="max-w-28 truncate text-muted-foreground">
                        {member.effectiveRole}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {pending ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t("assigneeSaving")}
        </p>
      ) : null}
    </div>
  );
}
