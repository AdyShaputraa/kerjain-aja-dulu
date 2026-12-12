import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";

import type { AnchorHTMLAttributes, ReactNode } from "react";

const { useTeamData, useTeamMutations } = vi.hoisted(() => ({
  useTeamData: vi.fn(),
  useTeamMutations: vi.fn(() => ({
    invite: { mutateAsync: vi.fn(), isPending: false },
    changeRole: { mutateAsync: vi.fn(), isPending: false },
    remove: { mutateAsync: vi.fn(), isPending: false },
    revoke: { mutateAsync: vi.fn(), isPending: false },
  })),
}));

vi.mock("@/lib/team/use-team", () => ({
  useTeamData,
  useTeamMutations,
  isTeamManager: (role: string) => role === "owner" || role === "admin",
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

import { TeamSettings } from "@/components/org-settings/team-settings";

import { renderWithIntl } from "./test-utils";

const membership = {
  id: "membership-owner",
  organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
  organizationName: "Acme",
  organizationSlug: "acme",
  role: "owner" as const,
  status: "active" as const,
};

const data = {
  session: {
    user: {
      id: "user-owner",
      email: "owner@example.com",
      name: "Owner",
      locale: "id",
      timezone: "UTC",
      emailVerifiedAt: "2026-01-01T00:00:00.000Z",
    },
    memberships: [membership],
  },
  membership,
  members: [
    {
      id: "membership-owner",
      userId: "user-owner",
      email: "owner@example.com",
      name: "Owner",
      role: "owner" as const,
      status: "active" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "membership-member",
      userId: "user-member",
      email: "member@example.com",
      name: "Member",
      role: "member" as const,
      status: "active" as const,
      createdAt: "2026-02-01T00:00:00.000Z",
    },
  ],
  invitations: [],
};

function queryResult(overrides: Record<string, unknown>) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe("TeamSettings", () => {
  beforeEach(() => {
    useTeamData.mockReset();
    useTeamMutations.mockClear();
  });

  it("announces loading with a status role", () => {
    useTeamData.mockReturnValue(queryResult({ isLoading: true }));

    renderWithIntl(<TeamSettings />);

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  });

  it("offers sign in for unauthenticated visitors", () => {
    useTeamData.mockReturnValue(
      queryResult({
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Unauthorized",
          status: 401,
          detail: "Sign in.",
          instance: "/api/v1/auth/me",
          requestId: "test",
          code: "UNAUTHENTICATED",
        }),
      }),
    );

    renderWithIntl(<TeamSettings />);

    expect(screen.getByText("Masuk untuk mengelola tim")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Masuk" })).toHaveAttribute("href", "/login");
  });

  it("shows a retryable error state", async () => {
    const refetch = vi.fn();
    useTeamData.mockReturnValue(
      queryResult({
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Server Error",
          status: 500,
          detail: "Boom",
          instance: "/api/v1/organizations/current/members",
          requestId: "test",
        }),
        refetch,
      }),
    );

    renderWithIntl(<TeamSettings />);

    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat tim");

    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(refetch).toHaveBeenCalled();
  });

  it("shows the member table and opens the invite dialog", async () => {
    const user = userEvent.setup();
    useTeamData.mockReturnValue(queryResult({ data }));

    renderWithIntl(<TeamSettings />);

    expect(screen.getByRole("heading", { name: "Anggota", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("member@example.com")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undang anggota" }));

    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Kami akan mengirim tautan undangan sekali pakai yang berlaku 7 hari.",
    );
  });

  it("shows the empty state when the organization has no members", () => {
    useTeamData.mockReturnValue(
      queryResult({
        data: {
          ...data,
          members: [],
        },
      }),
    );

    renderWithIntl(<TeamSettings />);

    expect(screen.getByText("Belum ada anggota")).toBeInTheDocument();
  });
});
