import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { register, resendVerification, getSession } = vi.hoisted(() => ({
  register: vi.fn(),
  resendVerification: vi.fn(),
  getSession: vi.fn(async () => null),
}));

vi.mock("@/lib/auth/session", () => ({
  register,
  resendVerification,
  getSession,
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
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

import { RegisterForm } from "@/components/auth/register-form";

import { renderWithIntl } from "./test-utils";

describe("RegisterForm", () => {
  beforeEach(() => {
    register.mockReset();
    resendVerification.mockReset();
    getSession.mockClear();
  });

  it("shows password strength feedback", async () => {
    const user = userEvent.setup();

    renderWithIntl(<RegisterForm />);

    await user.type(screen.getByLabelText(/^Password/), "short");

    expect(screen.getByText("Lemah")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Password/), "er123!ABCDEFGH");

    expect(screen.getByText("Kuat")).toBeInTheDocument();
  });

  it("rejects mismatched passwords without calling the API", async () => {
    const user = userEvent.setup();

    renderWithIntl(<RegisterForm />);

    await user.type(screen.getByLabelText("Email"), "member@example.com");
    await user.type(screen.getByLabelText(/^Password/), "correct horse battery staple");
    await user.type(screen.getByLabelText("Konfirmasi password"), "different password");
    await user.click(screen.getByRole("button", { name: "Daftar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Konfirmasi password tidak sama.");
    expect(register).not.toHaveBeenCalled();
  });

  it("registers and shows the verification notice with a resend action", async () => {
    const user = userEvent.setup();

    register.mockResolvedValue(undefined);
    resendVerification.mockResolvedValue(undefined);

    renderWithIntl(<RegisterForm />);

    await user.type(screen.getByLabelText(/^Nama/), "Member");
    await user.type(screen.getByLabelText("Email"), "member@example.com");
    await user.type(screen.getByLabelText(/^Password/), "correct horse battery staple");
    await user.type(screen.getByLabelText("Konfirmasi password"), "correct horse battery staple");
    await user.click(screen.getByRole("button", { name: "Daftar" }));

    await waitFor(() => {
      expect(register).toHaveBeenCalledWith({
        email: "member@example.com",
        password: "correct horse battery staple",
        name: "Member",
      });
    });

    expect(await screen.findByText("Cek email kamu")).toBeInTheDocument();
    expect(
      screen.getByText(/Kami mengirim tautan verifikasi ke member@example.com/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Kirim ulang email" }));

    await waitFor(() => {
      expect(resendVerification).toHaveBeenCalledWith("member@example.com");
    });
    expect(await screen.findByText("Email verifikasi dikirim ulang.")).toBeInTheDocument();
  });
});
