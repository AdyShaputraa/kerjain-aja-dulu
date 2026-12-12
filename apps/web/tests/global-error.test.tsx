import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }));

vi.mock("@sentry/nextjs", () => ({
  captureException,
}));

import GlobalError from "@/app/global-error";

describe("GlobalError", () => {
  afterEach(() => {
    captureException.mockClear();
    vi.restoreAllMocks();
  });

  it("reports the error to Sentry and offers a retry", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("render failed");
    const reset = vi.fn();
    const user = userEvent.setup();

    render(<GlobalError error={error} reset={reset} />);

    expect(captureException).toHaveBeenCalledWith(error);
    expect(screen.getByRole("heading", { name: "Halaman gagal dimuat" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Coba lagi / Try again" }));

    expect(reset).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });
});
