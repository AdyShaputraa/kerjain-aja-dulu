import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";

import { InviteMemberDialog } from "@/components/org-settings/invite-member-dialog";
import { MembersTable } from "@/components/org-settings/members-table";
import { PendingInvitationsList } from "@/components/org-settings/pending-invitations-list";

import { renderWithIntl } from "./test-utils";

import type { PendingInvitation, TeamMember } from "@/lib/api/team";

const owner: TeamMember = {
  id: "membership-owner",
  userId: "user-owner",
  email: "owner@example.com",
  name: "Owner",
  role: "owner",
  status: "active",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const member: TeamMember = {
  id: "membership-member",
  userId: "user-member",
  email: "member@example.com",
  name: "Member",
  role: "member",
  status: "active",
  createdAt: "2026-02-01T00:00:00.000Z",
};

const viewer: TeamMember = {
  id: "membership-viewer",
  userId: "user-viewer",
  email: "viewer@example.com",
  name: "Viewer",
  role: "viewer",
  status: "active",
  createdAt: "2026-03-01T00:00:00.000Z",
};

describe("MembersTable", () => {
  it("requests confirmation when an owner changes a role", async () => {
    const user = userEvent.setup();
    const onRequestRoleChange = vi.fn();

    renderWithIntl(
      <MembersTable
        members={[owner, member]}
        actorRole="owner"
        actorUserId="user-owner"
        onRequestRoleChange={onRequestRoleChange}
        onRequestRemove={vi.fn()}
      />,
    );

    await user.selectOptions(screen.getByLabelText("Ubah peran Member"), "viewer");

    expect(onRequestRoleChange).toHaveBeenCalledWith(member, "viewer");
  });

  it("disables role and removal controls for the last owner", () => {
    renderWithIntl(
      <MembersTable
        members={[owner, viewer]}
        actorRole="owner"
        actorUserId="user-owner"
        onRequestRoleChange={vi.fn()}
        onRequestRemove={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Ubah peran Owner")).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Hapus" })[0]).toBeDisabled();
    expect(screen.getAllByTitle("Owner terakhir tidak bisa diturunkan atau dihapus.")).toHaveLength(
      2,
    );
  });

  it("keeps viewers read-only", () => {
    renderWithIntl(
      <MembersTable
        members={[owner, member, viewer]}
        actorRole="viewer"
        actorUserId="user-viewer"
        onRequestRoleChange={vi.fn()}
        onRequestRemove={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Ubah peran Member")).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Hapus" })[0]).toBeDisabled();
    expect(
      screen.getAllByTitle("Hanya owner dan admin yang bisa mengelola anggota.").length,
    ).toBeGreaterThan(0);
  });
});

describe("InviteMemberDialog", () => {
  it("limits admins to member and viewer roles and submits the invite", async () => {
    const user = userEvent.setup();
    const onInvite = vi.fn(async () => ({}));
    const onOpenChange = vi.fn();

    renderWithIntl(
      <InviteMemberDialog open onOpenChange={onOpenChange} actorRole="admin" onInvite={onInvite} />,
    );

    const roleSelect = screen.getByLabelText("Peran");
    const options = within(roleSelect).getAllByRole("option");

    expect(options.map((option) => option.textContent)).toEqual(["Member", "Viewer"]);

    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "Kirim undangan" }));

    await waitFor(() => {
      expect(onInvite).toHaveBeenCalledWith({ email: "new@example.com", role: "member" });
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows a clear API error without closing", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onInvite = vi.fn(async () => {
      throw new ApiError({
        type: "about:blank",
        title: "Conflict",
        status: 409,
        detail: "This person is already an organization member.",
        instance: "/api/v1/organizations/current/invitations",
        requestId: "test",
        code: "ALREADY_MEMBER",
      });
    });

    renderWithIntl(
      <InviteMemberDialog open onOpenChange={onOpenChange} actorRole="owner" onInvite={onInvite} />,
    );

    await user.type(screen.getByLabelText("Email"), "member@example.com");
    await user.click(screen.getByRole("button", { name: "Kirim undangan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Orang ini sudah menjadi anggota organisasi.",
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("PendingInvitationsList", () => {
  const invitation: PendingInvitation = {
    id: "invitation-1",
    email: "invitee@example.com",
    role: "member",
    expiresAt: "2026-12-19T00:00:00.000Z",
    createdAt: "2026-12-12T00:00:00.000Z",
  };

  it("asks for confirmation before revoking", async () => {
    const user = userEvent.setup();
    const onRevoke = vi.fn(async () => undefined);

    renderWithIntl(<PendingInvitationsList invitations={[invitation]} onRevoke={onRevoke} />);

    await user.click(screen.getByRole("button", { name: "Cabut" }));

    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Undangan untuk invitee@example.com tidak akan bisa dipakai lagi.",
    );

    await user.click(screen.getByRole("button", { name: "Cabut undangan" }));

    await waitFor(() => {
      expect(onRevoke).toHaveBeenCalledWith("invitation-1");
    });
  });

  it("shows an empty state when nothing is pending", () => {
    renderWithIntl(<PendingInvitationsList invitations={[]} onRevoke={vi.fn()} />);

    expect(screen.getByText("Tidak ada undangan yang menunggu.")).toBeInTheDocument();
  });
});
