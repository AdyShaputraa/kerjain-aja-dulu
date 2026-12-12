import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { login, getSession, replace } = vi.hoisted(() => ({
  login: vi.fn(),
  getSession: vi.fn(async () => null),
  replace: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  login,
  getSession,
  oauthUrl: (provider: string) => `/oauth/${provider}`,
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

import { LoginForm } from "@/components/auth/login-form";
import { ApiError } from "@/lib/api/client";

import { renderWithIntl } from "./test-utils";

function apiError(code: string, status = 400) {
  return new ApiError({
    type: "about:blank",
    title: "Error",
    status,
    detail: "request failed",
    instance: "/api/v1/auth/login",
    requestId: "req-1",
    code,
  });
}

describe("LoginForm", () => {
  beforeEach(() => {
    login.mockReset();
    getSession.mockClear();
    replace.mockClear();
  });

  it("toggles password visibility", async () => {
    const user = userEvent.setup();

    renderWithIntl(<LoginForm />);

    const password = screen.getByLabelText("Password");

    expect(password).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Tampilkan password" }));

    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Sembunyikan password" })).toBeInTheDocument();
  });

  it("submits valid credentials and redirects to the workspace", async () => {
    const user = userEvent.setup();

    login.mockResolvedValue({
      id: "user-1",
      email: "member@example.com",
      name: "Member",
      locale: "id",
      timezone: "Asia/Jakarta",
    });

    renderWithIntl(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "member@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse battery staple");
    await user.click(screen.getByRole("button", { name: "Masuk" }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith("member@example.com", "correct horse battery staple");
    });
    expect(replace).toHaveBeenCalledWith("/dashboard");
  });

  it("does not submit twice while the request is pending", async () => {
    const user = userEvent.setup();
    let resolveLogin: (value: unknown) => void = () => undefined;

    login.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve;
      }),
    );

    renderWithIntl(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "member@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse battery staple");

    const submit = screen.getByRole("button", { name: "Masuk" });

    await user.click(submit);
    await user.click(submit);

    expect(login).toHaveBeenCalledOnce();

    resolveLogin({
      id: "user-1",
      email: "member@example.com",
      name: "Member",
      locale: "id",
      timezone: "Asia/Jakarta",
    });
  });

  it("shows a translated error for invalid credentials", async () => {
    const user = userEvent.setup();

    login.mockRejectedValue(apiError("INVALID_CREDENTIALS", 401));

    renderWithIntl(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "member@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.click(screen.getByRole("button", { name: "Masuk" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email atau password salah.");
  });

  it("renders OAuth entry points", () => {
    renderWithIntl(<LoginForm />, { locale: "en" });

    expect(screen.getByRole("link", { name: "Google" })).toHaveAttribute("href", "/oauth/google");
    expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "/oauth/github");
  });
});
