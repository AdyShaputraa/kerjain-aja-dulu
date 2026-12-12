import { screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifyEmail, resendVerification, refreshSession, replace } = vi.hoisted(() => ({
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
  refreshSession: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  verifyEmail,
  resendVerification,
  refreshSession,
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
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

import { AuthCallback } from "@/components/auth/auth-callback";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { VerifyEmail } from "@/components/auth/verify-email";

import { renderWithIntl } from "./test-utils";

describe("VerifyEmail", () => {
  beforeEach(() => {
    verifyEmail.mockReset();
    resendVerification.mockReset();
  });

  it("verifies the token and shows the success state", async () => {
    verifyEmail.mockResolvedValue(undefined);

    renderWithIntl(<VerifyEmail token="verification-token" />);

    expect(await screen.findByText("Email terverifikasi")).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledWith("verification-token");
    expect(screen.getByRole("link", { name: "Ke halaman login" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("shows the resend flow when the token is missing", () => {
    renderWithIntl(<VerifyEmail token={null} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Token verifikasi tidak ditemukan di tautan.",
    );
    expect(screen.getByRole("button", { name: "Kirim ulang verifikasi" })).toBeInTheDocument();
  });
});

describe("ResetPasswordForm", () => {
  it("explains a missing reset token", () => {
    renderWithIntl(<ResetPasswordForm token={null} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tautan reset tidak valid atau sudah kedaluwarsa.",
    );
  });

  it("renders the new password fields for a token", () => {
    renderWithIntl(<ResetPasswordForm token="reset-token" />);

    expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
    expect(screen.getByLabelText("Konfirmasi password")).toBeInTheDocument();
  });
});

describe("AuthCallback", () => {
  beforeEach(() => {
    refreshSession.mockReset();
    replace.mockClear();
  });

  it("redirects to the workspace after refreshing the session", async () => {
    refreshSession.mockResolvedValue(true);

    renderWithIntl(<AuthCallback />);

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("shows a recoverable error when the session cannot be refreshed", async () => {
    refreshSession.mockResolvedValue(false);

    renderWithIntl(<AuthCallback />);

    expect(await screen.findByText("Login gagal")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kembali ke login" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});
