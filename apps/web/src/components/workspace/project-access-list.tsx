"use client";

import { useTranslations } from "next-intl";

import type { ProjectAccessMember, WorkspaceRole } from "@/lib/api/workspace";

interface ProjectAccessListProps {
  members: ProjectAccessMember[];
  actorUserId: string;
  canManage: boolean;
  pendingUserId?: string | null;
  onChangeOverride: (member: ProjectAccessMember, role: WorkspaceRole | null) => void;
}

function ProjectAccessList({
  members,
  actorUserId,
  canManage,
  pendingUserId,
  onChangeOverride,
}: ProjectAccessListProps) {
  const t = useTranslations("ProjectSettings");
  const roleT = useTranslations("Settings.roles");
  const sourceT = useTranslations("Settings.sources");

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[42rem] text-sm">
        <caption className="sr-only">{t("accessTableLabel")}</caption>
        <thead>
          <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
            <th scope="col" className="py-2 pr-3 font-medium">
              {t("columns.member")}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t("columns.organizationRole")}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t("columns.overrideRole")}
            </th>
            <th scope="col" className="py-2 pr-3 font-medium">
              {t("columns.effectiveRole")}
            </th>
            {canManage ? (
              <th scope="col" className="py-2 font-medium">
                {t("columns.actions")}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            const name = member.name ?? member.email;
            const pending = pendingUserId === member.userId;
            const canDemote = canManage && member.organizationRole === "member";
            const selectValue = member.overrideRole ?? "organization";

            return (
              <tr key={member.userId} className="border-b border-border/70 last:border-0">
                <td className="py-3 pr-3">
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      {name}
                      {member.userId === actorUserId ? (
                        <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {t("you")}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">{member.email}</p>
                  </div>
                </td>
                <td className="py-3 pr-3">{roleT(member.organizationRole)}</td>
                <td className="py-3 pr-3">
                  {member.overrideRole ? (
                    roleT(member.overrideRole)
                  ) : (
                    <span className="text-muted-foreground">{t("noOverride")}</span>
                  )}
                </td>
                <td className="py-3 pr-3">
                  <span className="inline-flex items-center gap-2">
                    {roleT(member.effectiveRole)}
                    {member.source !== "organization" ? (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        {sourceT(member.source)}
                      </span>
                    ) : null}
                  </span>
                </td>
                {canManage ? (
                  <td className="py-3">
                    {canDemote ? (
                      <label className="sr-only" htmlFor={`override-${member.userId}`}>
                        {t("overrideFor", { name })}
                      </label>
                    ) : null}
                    {canDemote ? (
                      <select
                        id={`override-${member.userId}`}
                        value={selectValue}
                        disabled={pending}
                        onChange={(event) => {
                          const value = event.target.value;

                          onChangeOverride(member, value === "organization" ? null : "viewer");
                        }}
                        className="h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      >
                        <option value="organization">{t("followOrganization")}</option>
                        <option value="viewer">{roleT("viewer")}</option>
                      </select>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t("managedByOrganization")}
                      </span>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export { ProjectAccessList };
