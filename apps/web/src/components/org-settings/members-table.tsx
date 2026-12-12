"use client";

import { Trash2, UserRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import { RoleSelect } from "./role-select";

import type { TeamMember, TeamRole } from "@/lib/api/team";

const ALL_ROLES: TeamRole[] = ["owner", "admin", "member", "viewer"];
const ADMIN_ROLES: TeamRole[] = ["member", "viewer"];

interface MembersTableProps {
  members: TeamMember[];
  actorRole: TeamRole;
  actorUserId: string;
  onRequestRoleChange: (member: TeamMember, role: TeamRole) => void;
  onRequestRemove: (member: TeamMember) => void;
}

function MembersTable({
  members,
  actorRole,
  actorUserId,
  onRequestRoleChange,
  onRequestRemove,
}: MembersTableProps) {
  const t = useTranslations("Team");
  const format = useFormatter();
  const ownerCount = members.filter((member) => member.role === "owner").length;
  const canManage = actorRole === "owner" || actorRole === "admin";
  const roleOptions = actorRole === "owner" ? ALL_ROLES : ADMIN_ROLES;

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-soft">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <caption className="sr-only">{t("membersHeading")}</caption>
        <thead className="border-b border-border bg-muted/50 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">
              {t("columns.member")}
            </th>
            <th scope="col" className="px-4 py-3">
              {t("columns.role")}
            </th>
            <th scope="col" className="px-4 py-3">
              {t("columns.joined")}
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              {t("columns.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            const displayName = member.name ?? member.email;
            const isSelf = member.userId === actorUserId;
            const isLastOwner = member.role === "owner" && ownerCount <= 1;
            const canManageTarget =
              actorRole === "owner" ||
              (actorRole === "admin" && (member.role === "member" || member.role === "viewer"));
            const roleDisabled = !canManage || !canManageTarget || isLastOwner;
            const removeDisabled = !canManage || !canManageTarget || isLastOwner || isSelf;
            const hint = isLastOwner
              ? t("lastOwnerHint")
              : isSelf
                ? t("selfRemoveHint")
                : !canManage
                  ? t("manageForbiddenHint")
                  : undefined;

            return (
              <tr
                key={member.id}
                className="border-b border-border last:border-0 hover:bg-muted/30"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"
                    >
                      <UserRound className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {displayName}
                        {isSelf ? (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            {t("you")}
                          </span>
                        ) : null}
                      </p>
                      {member.name ? (
                        <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <RoleSelect
                    value={member.role}
                    options={roleOptions.includes(member.role) ? roleOptions : [member.role]}
                    disabled={roleDisabled}
                    label={t("changeRoleFor", { name: displayName })}
                    title={hint}
                    onChange={(role) => onRequestRoleChange(member, role)}
                  />
                </td>
                <td className="px-4 py-3 text-sm text-muted-foreground">
                  {format.dateTime(new Date(member.createdAt), { dateStyle: "medium" })}
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={removeDisabled}
                    title={hint}
                    onClick={() => onRequestRemove(member)}
                  >
                    <Trash2 aria-hidden="true" />
                    {t("remove")}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export { MembersTable };
