import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchInvitationDetails, acceptInvitation, getSession, getAccessToken } = vi.hoisted(() => ({
  fetchInvitationDetails: vi.fn(),
  acceptInvitation: vi.fn(),
  getSession: vi.fn(),
  getAccessToken: vi.fn(() => "access-token"),
}));

vi.mock("@/lib/api/invitations", () => ({
  fetchInvitationDetails,
  acceptInvitation,
}));

vi.mock("@/lib/auth/session", () => ({
  getSession,
  getAccessToken,
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));

import { AcceptInvitation } from "@/components/org-settings/accept-invitation";

import { renderWithIntl } from "./test-utils";

function renderPage(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return renderWithIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const details = {
  email: "invitee@example.com",
  role: "member" as const,
  organizationName: "Acme",
  organizationSlug: "acme",
  expiresAt: "2026-12-19T00:00:00.000Z",
  status: "pending" as const,
  hasAccount: false,
};

describe("AcceptInvitation", () => {
  beforeEach(() => {
    fetchInvitationDetails.mockReset();
    acceptInvitation.mockReset();
    getSession.mockReset();
    getAccessToken.mockClear();
  });

  it("shows a clear message when the token is missing", () => {
    renderPage(<AcceptInvitation token={null} />);

    expect(screen.getByText("Tautan undangan ini tidak memiliki token.")).toBeInTheDocument();
  });

  it("asks existing accounts to sign in with the invited email", async () => {
    getSession.mockResolvedValue(null);
    fetchInvitationDetails.mockResolvedValue({ ...details, hasAccount: true });

    renderPage(<AcceptInvitation token="invite-token" />);

    expect(
      await screen.findByText("Masuk dengan invitee@example.com untuk menerima undangan ini."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Masuk" })).toHaveAttribute(
      "href",
      "/login?next=%2Finvitations%2Faccept%3Ftoken%3Dinvite-token",
    );
  });

  it("creates an account and accepts the invitation", async () => {
    const user = userEvent.setup();
    getSession.mockResolvedValue(null);
    fetchInvitationDetails.mockResolvedValue(details);
    acceptInvitation.mockResolvedValue({
      status: "accepted",
      organizationId: "org-1",
      membershipId: "membership-1",
      role: "member",
      email: details.email,
    });

    renderPage(<AcceptInvitation token="invite-token" />);

    await user.type(await screen.findByLabelText("Nama"), "Invitee");
    await user.type(screen.getByLabelText(/^Password/), "correct horse battery staple");
    await user.type(screen.getByLabelText("Konfirmasi password"), "correct horse battery staple");
    await user.click(screen.getByRole("button", { name: "Buat akun dan terima" }));

    await waitFor(() => {
      expect(acceptInvitation).toHaveBeenCalledWith(
        "invite-token",
        { name: "Invitee", password: "correct horse battery staple" },
        "access-token",
      );
    });
    expect(await screen.findByText("Undangan diterima")).toBeInTheDocument();
  });

  it("accepts directly for the signed-in invited account", async () => {
    const user = userEvent.setup();
    getSession.mockResolvedValue({
      user: { id: "user-1", email: details.email, name: "Invitee" },
      memberships: [],
    });
    fetchInvitationDetails.mockResolvedValue({ ...details, hasAccount: true });
    acceptInvitation.mockResolvedValue({
      status: "accepted",
      organizationId: "org-1",
      membershipId: "membership-1",
      role: "member",
      email: details.email,
    });

    renderPage(<AcceptInvitation token="invite-token" />);

    await user.click(await screen.findByRole("button", { name: "Terima undangan" }));

    await waitFor(() => {
      expect(acceptInvitation).toHaveBeenCalledWith("invite-token", {}, "access-token");
    });
  });
});
