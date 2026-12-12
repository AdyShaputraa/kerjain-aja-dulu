import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { setTheme } = vi.hoisted(() => ({ setTheme: vi.fn() }));

vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: "system",
    resolvedTheme: "light",
    setTheme,
  }),
}));

import { ThemeToggle } from "@/components/theme-toggle";

import { renderWithIntl } from "./test-utils";

describe("ThemeToggle", () => {
  beforeEach(() => {
    setTheme.mockClear();
  });

  it("renders after mount and switches the theme", async () => {
    const user = userEvent.setup();

    renderWithIntl(<ThemeToggle />);

    const trigger = await screen.findByRole("button", { name: "Ubah tema" });

    await waitFor(() => expect(trigger).toBeEnabled());

    await user.click(trigger);

    await user.click(await screen.findByRole("menuitemradio", { name: "Gelap" }));

    expect(setTheme).toHaveBeenCalledWith("dark");
  });

  it("marks the active theme as checked", async () => {
    const user = userEvent.setup();

    renderWithIntl(<ThemeToggle />, { locale: "en" });

    await user.click(await screen.findByRole("button", { name: "Change theme" }));

    expect(await screen.findByRole("menuitemradio", { name: "System" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
});
