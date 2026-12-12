"use client";

import { LogIn, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { ApiError } from "@/lib/api/client";
import { isTeamManager, useTeamData, useTeamMutations } from "@/lib/team/use-team";

import { ConfirmDialog } from "./confirm-dialog";
import { InviteMemberDialog } from "./invite-member-dialog";
import { MembersTable } from "./members-table";
import { PendingInvitationsList } from "./pending-invitations-list";
import { RemoveMemberDialog } from "./remove-member-dialog";
import { teamErrorMessage } from "./team-errors";

import type { TeamMember, TeamRole } from "@/lib/api/team";

interface PendingRoleChange {
  member: TeamMember;
  role: TeamRole;
}

function TeamSettings() {
  const t = useTranslations("Team");
  const { data, isLoading, isError, error, refetch } = useTeamData();
  const organizationId = data?.membership.organizationId;
  const mutations = useTeamMutations(organizationId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pendingRole, setPendingRole] = useState<PendingRoleChange | null>(null);
  const [pendingRemove, setPendingRemove] = useState<TeamMember | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <LoadingState label={t("loading")} rows={5} />
      </div>
    );
  }

  if (isError || !data) {
    const authProblem =
      error instanceof ApiError &&
      (error.status === 401 || error.problem.code === "NO_ACTIVE_MEMBERSHIP");

    if (authProblem) {
      return (
        <div className="mx-auto w-full max-w-3xl">
          <EmptyState
            icon={LogIn}
            title={t("unauthenticatedTitle")}
            description={t("unauthenticatedDescription")}
            action={
              <Button asChild>
                <Link href="/login">{t("signIn")}</Link>
              </Button>
            }
          />
        </div>
      );
    }

    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorState
          title={t("errorTitle")}
          description={t("errorDescription")}
          retryLabel={t("retry")}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const { membership, members, invitations } = data;
  const canManage = isTeamManager(membership.role);
  const memberName = (member: TeamMember) => member.name ?? member.email;

  function announce(message: string): void {
    setAnnouncement(message);
    toast.success(message);
  }

  async function handleRoleChange(): Promise<void> {
    if (!pendingRole) {
      return;
    }

    setRoleError(null);

    try {
      await mutations.changeRole.mutateAsync({
        membershipId: pendingRole.member.id,
        role: pendingRole.role,
      });
      announce(
        t("successRole", {
          name: memberName(pendingRole.member),
        }),
      );
      setPendingRole(null);
    } catch (cause) {
      setRoleError(teamErrorMessage(cause, t));
    }
  }

  async function handleRemove(): Promise<void> {
    if (!pendingRemove) {
      return;
    }

    setRemoveError(null);

    try {
      await mutations.remove.mutateAsync(pendingRemove.id);
      announce(t("successRemoved", { name: memberName(pendingRemove) }));
      setPendingRemove(null);
    } catch (cause) {
      setRemoveError(teamErrorMessage(cause, t));
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-[0.3em] text-sky-600 uppercase dark:text-sky-400">
            {t("eyebrow")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        {canManage ? (
          <Button type="button" onClick={() => setInviteOpen(true)}>
            <UserPlus aria-hidden="true" />
            {t("invite")}
          </Button>
        ) : null}
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {!canManage ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {t("readOnlyNotice")}
        </p>
      ) : null}

      <section aria-labelledby="members-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="members-heading" className="text-lg font-semibold tracking-tight">
            {t("membersHeading")}
          </h2>
          <span className="text-sm text-muted-foreground">
            {t("membersCount", { count: members.length })}
          </span>
        </div>

        {members.length === 0 ? (
          <EmptyState
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              canManage ? (
                <Button type="button" size="sm" onClick={() => setInviteOpen(true)}>
                  <UserPlus aria-hidden="true" />
                  {t("invite")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <MembersTable
            members={members}
            actorRole={membership.role}
            actorUserId={data.session.user.id}
            onRequestRoleChange={(member, role) => {
              setRoleError(null);
              setPendingRole({ member, role });
            }}
            onRequestRemove={(member) => {
              setRemoveError(null);
              setPendingRemove(member);
            }}
          />
        )}
      </section>

      {canManage ? (
        <PendingInvitationsList
          invitations={invitations}
          onRevoke={(invitationId) => mutations.revoke.mutateAsync(invitationId)}
          onRevoked={(invitation) => announce(t("successRevoked", { email: invitation.email }))}
        />
      ) : null}

      <InviteMemberDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        actorRole={membership.role}
        onInvite={mutations.invite.mutateAsync}
        onInvited={(email) => announce(t("successInvited", { email }))}
      />

      <ConfirmDialog
        open={pendingRole !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingRole(null);
            setRoleError(null);
          }
        }}
        title={t("changeRoleTitle")}
        description={t("changeRoleDescription", {
          name: pendingRole ? memberName(pendingRole.member) : "",
          from: pendingRole ? t(`roles.${pendingRole.member.role}`) : "",
          to: pendingRole ? t(`roles.${pendingRole.role}`) : "",
        })}
        confirmLabel={t("saveRole")}
        pendingLabel={t("saving")}
        pending={mutations.changeRole.isPending}
        error={roleError}
        onConfirm={handleRoleChange}
      />

      <RemoveMemberDialog
        member={pendingRemove}
        onOpenChange={(open) => {
          if (!open) {
            setPendingRemove(null);
            setRemoveError(null);
          }
        }}
        onConfirm={handleRemove}
        pending={mutations.remove.isPending}
        error={removeError}
      />
    </div>
  );
}

export { TeamSettings };
