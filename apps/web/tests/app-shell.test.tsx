import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ replace, push: vi.fn(), prefetch: vi.fn() }),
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
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: "system",
    resolvedTheme: "light",
    setTheme: vi.fn(),
  }),
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({ data: undefined, isLoading: false }),
}));

vi.mock("@/lib/search/use-search", () => ({
  useGlobalSearch: () => ({
    results: [],
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/notifications/use-notifications", () => ({
  useUnreadNotificationCount: () => ({
    unreadCount: 0,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }),
  useNotificationMutations: () => ({
    markRead: { mutate: vi.fn(), isPending: false },
    markAllRead: { mutate: vi.fn(), isPending: false },
  }),
}));

import { AppShell } from "@/components/app-shell/app-shell";

import { renderWithIntl } from "./test-utils";

function renderShell(locale: "id" | "en" = "id") {
  return renderWithIntl(
    <AppShell>
      <h1>Konten halaman</h1>
    </AppShell>,
    { locale },
  );
}

describe("AppShell", () => {
  it("has no critical accessibility violations", async () => {
    const { container } = renderShell();
    const result = await axe.run(container);

    expect(result.violations.filter((violation) => violation.impact === "critical")).toEqual([]);
  });

  beforeEach(() => {
    window.localStorage.clear();
    replace.mockClear();
  });

  it("offers a skip link to the main content", () => {
    renderShell();

    expect(screen.getByRole("link", { name: "Lewati ke konten" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("marks the active route with aria-current", () => {
    renderShell();

    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });

    expect(within(sidebar).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(sidebar).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it("links to the settings workspace", () => {
    renderShell();

    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });

    expect(within(sidebar).getByRole("link", { name: "Pengaturan" })).toHaveAttribute(
      "href",
      "/settings/profile",
    );
  });

  it("translates the shell for the English locale", () => {
    renderShell("en");

    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });

    expect(screen.getByRole("link", { name: "Skip to content" })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(within(sidebar).getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings/profile",
    );
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "User menu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change language" })).toBeInTheDocument();
  });

  it("collapses and expands the sidebar from the topbar", async () => {
    const user = userEvent.setup();

    renderShell();

    const collapse = screen.getByRole("button", { name: "Ciutkan sidebar" });

    expect(collapse).toHaveAttribute("aria-expanded", "true");

    await user.click(collapse);

    const expand = await screen.findByRole("button", { name: "Perluas sidebar" });

    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(window.localStorage.getItem("sidebar-collapsed")).toBe("true");
  });

  it("restores the collapsed state from local storage", async () => {
    window.localStorage.setItem("sidebar-collapsed", "true");

    renderShell();

    expect(await screen.findByRole("button", { name: "Perluas sidebar" })).toBeInTheDocument();
  });

  it("opens the mobile navigation and closes it with Escape", async () => {
    const user = userEvent.setup();

    renderShell();

    await user.click(screen.getByRole("button", { name: "Buka navigasi" }));

    const dialog = await screen.findByRole("dialog", { name: "Navigasi" });

    expect(dialog).toHaveAccessibleDescription("Menu utama aplikasi untuk layar kecil.");
    expect(within(dialog).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Navigasi" })).not.toBeInTheDocument();
    });
  });

  it("opens the user menu", async () => {
    const user = userEvent.setup();

    renderShell();

    await user.click(screen.getByRole("button", { name: "Menu pengguna" }));

    expect(await screen.findByRole("menuitem", { name: "Profil" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Keluar" })).toBeInTheDocument();
  });

  it("switches locale through the language menu", async () => {
    const user = userEvent.setup();

    renderShell();

    await user.click(screen.getByRole("button", { name: "Ubah bahasa" }));

    const indonesian = await screen.findByRole("menuitemradio", { name: /Bahasa Indonesia/ });
    const english = screen.getByRole("menuitemradio", { name: /English/ });

    expect(indonesian).toHaveAttribute("aria-checked", "true");
    expect(english).toHaveAttribute("aria-checked", "false");

    await user.click(english);

    expect(replace).toHaveBeenCalledWith("/dashboard", { locale: "en" });
  });
});
