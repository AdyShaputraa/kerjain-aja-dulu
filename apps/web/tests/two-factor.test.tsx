import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TwoFactorChallenge } from "@/components/auth/two-factor-challenge";

import { renderWithIntl } from "./test-utils";

const { completeTwoFactorLogin, onSuccess, onCancel } = vi.hoisted(() => ({
  completeTwoFactorLogin: vi.fn(),
  onSuccess: vi.fn(),
  onCancel: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  completeTwoFactorLogin,
}));

describe("TwoFactorChallenge", () => {
  beforeEach(() => {
    completeTwoFactorLogin.mockReset();
    onSuccess.mockReset();
    onCancel.mockReset();
  });

  it("submits a six digit authenticator code", async () => {
    const user = userEvent.setup();

    completeTwoFactorLogin.mockResolvedValue({
      id: "user-1",
      email: "member@example.com",
      name: "Member",
      locale: "id",
      timezone: "Asia/Jakarta",
    });

    renderWithIntl(
      <TwoFactorChallenge
        challengeToken="challenge-token"
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    );

    const input = screen.getByLabelText("Kode autentikasi");

    expect(input).toHaveFocus();
    await user.type(input, "123456");
    await user.click(screen.getByRole("button", { name: "Verifikasi dan masuk" }));

    await waitFor(() => {
      expect(completeTwoFactorLogin).toHaveBeenCalledWith("challenge-token", { code: "123456" });
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it("switches to a recovery code and can go back", async () => {
    const user = userEvent.setup();

    completeTwoFactorLogin.mockResolvedValue({
      id: "user-1",
      email: "member@example.com",
      name: "Member",
      locale: "id",
      timezone: "Asia/Jakarta",
    });

    renderWithIntl(
      <TwoFactorChallenge
        challengeToken="challenge-token"
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Pakai kode recovery" }));
    await user.type(screen.getByLabelText("Kode recovery"), "abcd-efgh");
    await user.click(screen.getByRole("button", { name: "Verifikasi dan masuk" }));

    await waitFor(() => {
      expect(completeTwoFactorLogin).toHaveBeenCalledWith("challenge-token", {
        recoveryCode: "ABCD-EFGH",
      });
    });

    await user.click(screen.getByRole("button", { name: "Kembali ke login" }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("shows an error and keeps the challenge on failure", async () => {
    const user = userEvent.setup();

    completeTwoFactorLogin.mockRejectedValue(new Error("The code is invalid."));

    renderWithIntl(
      <TwoFactorChallenge
        challengeToken="challenge-token"
        onSuccess={onSuccess}
        onCancel={onCancel}
      />,
    );

    await user.type(screen.getByLabelText("Kode autentikasi"), "000000");
    await user.click(screen.getByRole("button", { name: "Verifikasi dan masuk" }));

    expect(await screen.findByText("Terjadi kesalahan. Coba lagi.")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
