import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    children: ReactNode;
  }) => (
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

import { AppShell } from "@/components/app-shell/app-shell";

function renderShell() {
  return render(
    <AppShell>
      <h1>Konten halaman</h1>
    </AppShell>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    window.localStorage.clear();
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

  it("renders upcoming destinations as disabled entries", () => {
    renderShell();

    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    const soonItem = within(sidebar).getByTitle("Proyek segera hadir");

    expect(soonItem).toHaveAttribute("aria-disabled", "true");
    expect(within(soonItem).queryByRole("link")).not.toBeInTheDocument();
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
});
