import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { NotificationPreference } from "@/lib/api/notifications";
import type { UserProfile } from "@/lib/api/users";
import type { ReactNode } from "react";

const {
  replace,
  updateProfileMutate,
  updatePreferencesMutate,
  updateOrganizationMutate,
  updateNotificationPreferences,
  setTheme,
} = vi.hoisted(() => ({
  replace: vi.fn(),
  updateProfileMutate: vi.fn(),
  updatePreferencesMutate: vi.fn(),
  updateOrganizationMutate: vi.fn(),
  updateNotificationPreferences: vi.fn(),
  setTheme: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: () => "/settings/profile",
  useRouter: () => ({ replace, push: vi.fn() }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({
    data: {
      membership: {
        organizationId: "org-1",
        organizationName: "Acme",
        organizationSlug: "acme",
        role: "owner",
        status: "active",
        id: "membership-1",
      },
      session: { user: { id: "user-1" } },
    },
    isLoading: false,
  }),
}));

const organizationState = vi.hoisted(() => ({
  organization: {
    id: "org-1",
    name: "Acme",
    slug: "acme",
    allowedEmailDomains: ["example.com"],
    defaultRole: "member" as const,
    timezone: "UTC",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  role: "owner" as "owner" | "admin",
}));

const profileState = vi.hoisted(() => ({
  profile: null as UserProfile | null,
  isLoading: false,
  isError: false,
}));

vi.mock("@/lib/settings/use-settings", () => ({
  useUserProfile: () => ({
    profile: profileState.profile,
    isLoading: profileState.isLoading,
    isError: profileState.isError,
    error: null,
    refetch: vi.fn(),
  }),
  useUserSettingsMutations: () => ({
    updateProfile: { mutateAsync: updateProfileMutate, isPending: false },
    updatePreferences: { mutateAsync: updatePreferencesMutate, isPending: false },
  }),
  useOrganizationSettings: () => ({
    organization: organizationState.organization,
    membership: { role: organizationState.role, organizationId: "org-1" },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useOrganizationSettingsMutations: () => ({
    updateOrganization: { mutateAsync: updateOrganizationMutate, isPending: false },
  }),
}));

vi.mock("@/lib/api/team", () => ({
  fetchInvitations: vi.fn(async () => [
    {
      id: "invitation-1",
      email: "pending@example.com",
      role: "member",
      expiresAt: "2026-12-20T00:00:00.000Z",
      createdAt: "2026-12-13T00:00:00.000Z",
    },
  ]),
}));

const notificationPreferences = vi.hoisted(
  () =>
    [
      { type: "mention", inApp: true, email: true, updatedAt: "" },
      { type: "assignment", inApp: true, email: true, updatedAt: "" },
      { type: "comment", inApp: true, email: false, updatedAt: "" },
      { type: "due_date", inApp: false, email: true, updatedAt: "" },
    ] as NotificationPreference[],
);

vi.mock("@/lib/api/notifications", () => ({
  fetchNotificationPreferences: vi.fn(async () => notificationPreferences),
  updateNotificationPreferences,
  setTheme: vi.fn(),
}));

import { NotificationPreferencesSettings } from "@/components/settings/notification-preferences-settings";
import { OrganizationSettings } from "@/components/settings/organization-settings";
import { PreferenceSettings } from "@/components/settings/preference-settings";
import { ProfileSettings } from "@/components/settings/profile-settings";

import { renderWithIntl } from "./test-utils";

function profile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "user-1",
    email: "andi@example.com",
    name: "Andi",
    locale: "id",
    timezone: "Asia/Jakarta",
    emailVerifiedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    preferences: { theme: "system", locale: "id" },
    ...overrides,
  };
}

function renderWithQuery(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  queryClient.setQueryData(
    ["team", "invitations", "org-1"],
    [
      {
        id: "invitation-1",
        email: "pending@example.com",
        role: "member",
        expiresAt: "2026-12-20T00:00:00.000Z",
        createdAt: "2026-12-13T00:00:00.000Z",
      },
    ],
  );

  return renderWithIntl(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>, {
    locale: "id",
  });
}

describe("ProfileSettings", () => {
  beforeEach(() => {
    profileState.profile = profile();
    profileState.isLoading = false;
    profileState.isError = false;
    replace.mockClear();
    updateProfileMutate.mockReset();
    updateProfileMutate.mockResolvedValue(profile());
  });

  it("shows a read-only email and saves name, locale, and timezone", async () => {
    renderWithIntl(<ProfileSettings />);

    const email = screen.getByLabelText("Email");

    expect(email).toBeDisabled();
    expect(screen.getByText(/Email dipakai untuk masuk/)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Nama tampilan"));
    await userEvent.type(screen.getByLabelText("Nama tampilan"), "Andi Baru");
    await userEvent.selectOptions(screen.getByLabelText("Bahasa"), "en");
    await userEvent.selectOptions(screen.getByLabelText("Zona waktu"), "America/New_York");
    await userEvent.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    await waitFor(() =>
      expect(updateProfileMutate).toHaveBeenCalledWith({
        name: "Andi Baru",
        locale: "en",
        timezone: "America/New_York",
      }),
    );
    expect(replace).toHaveBeenCalledWith("/settings/profile", { locale: "en" });
    expect(await screen.findByText("Profil tersimpan.")).toBeInTheDocument();
  });

  it("shows loading and error states", () => {
    profileState.isLoading = true;
    const { unmount } = renderWithIntl(<ProfileSettings />);

    expect(screen.getByText("Memuat profil")).toBeInTheDocument();
    unmount();

    profileState.isLoading = false;
    profileState.isError = true;
    renderWithIntl(<ProfileSettings />);

    expect(screen.getByText("Gagal memuat profil")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
  });

  it("has no critical axe violations", async () => {
    const { container } = renderWithIntl(<ProfileSettings />);
    const result = await axe.run(container);

    expect(result.violations.filter((violation) => violation.impact === "critical")).toEqual([]);
  });
});

describe("PreferenceSettings", () => {
  beforeEach(() => {
    profileState.profile = profile();
    profileState.isLoading = false;
    profileState.isError = false;
    updatePreferencesMutate.mockReset();
    updatePreferencesMutate.mockResolvedValue(
      profile({ preferences: { theme: "dark", locale: "id" } }),
    );
  });

  it("saves theme and links to notification channels", async () => {
    renderWithIntl(<PreferenceSettings />);

    await userEvent.selectOptions(screen.getByLabelText("Tema"), "dark");
    await userEvent.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    await waitFor(() =>
      expect(updatePreferencesMutate).toHaveBeenCalledWith({ theme: "dark", locale: "id" }),
    );
    expect(screen.getByRole("link", { name: "Kelola notifikasi" })).toHaveAttribute(
      "href",
      "/settings/notifications",
    );
  });
});

describe("NotificationPreferencesSettings", () => {
  beforeEach(() => {
    updateNotificationPreferences.mockReset();
    updateNotificationPreferences.mockResolvedValue(notificationPreferences);
  });

  it("renders channel toggles and saves a change", async () => {
    renderWithQuery(<NotificationPreferencesSettings />);

    await waitFor(() => expect(screen.getByText("Mention")).toBeInTheDocument());

    const mentions = screen.getAllByRole("checkbox")[0]!;

    expect(mentions).toBeChecked();
    await userEvent.click(mentions);

    await waitFor(() =>
      expect(updateNotificationPreferences).toHaveBeenCalledWith("org-1", [
        { type: "mention", inApp: false },
      ]),
    );
  });
});

describe("OrganizationSettings", () => {
  beforeEach(() => {
    updateOrganizationMutate.mockReset();
    updateOrganizationMutate.mockResolvedValue({});
    organizationState.role = "owner";
  });

  it("adds a domain and saves the organization", async () => {
    renderWithQuery(<OrganizationSettings />);

    await userEvent.type(screen.getByLabelText("Tambah domain"), "internal.co.id");
    await userEvent.click(screen.getByRole("button", { name: "Tambah" }));

    expect(screen.getByText("@internal.co.id")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    await waitFor(() =>
      expect(updateOrganizationMutate).toHaveBeenCalledWith({
        name: "Acme",
        allowedEmailDomains: ["example.com", "internal.co.id"],
        defaultRole: "member",
      }),
    );
  });

  it("is read-only for admins and viewers", () => {
    organizationState.role = "admin";

    renderWithQuery(<OrganizationSettings />);

    expect(screen.getByText(/Hanya owner yang dapat mengubah/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nama organisasi")).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Simpan perubahan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tambah" })).not.toBeInTheDocument();
  });

  it("warns when a removed domain has a pending invitation", async () => {
    renderWithQuery(<OrganizationSettings />);

    await waitFor(() => expect(screen.getByText("@example.com")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Hapus domain example.com" }));

    await waitFor(() =>
      expect(screen.getByText(/Undangan aktif memakai @example.com/)).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole("button", { name: "Hapus domain" }));

    expect(screen.queryByText("@example.com")).not.toBeInTheDocument();
  });
});
