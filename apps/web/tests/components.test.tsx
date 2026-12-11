import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

describe("Button", () => {
  it("renders the primary variant by default", () => {
    render(<Button>Simpan</Button>);

    const button = screen.getByRole("button", { name: "Simpan" });

    expect(button).toHaveAttribute("data-variant", "default");
    expect(button).toBeEnabled();
  });

  it("supports disabled state", () => {
    render(<Button disabled>Hapus</Button>);

    expect(screen.getByRole("button", { name: "Hapus" })).toBeDisabled();
  });

  it("renders as a child element when asChild is set", () => {
    render(
      <Button asChild>
        <a href="/design-system">Design system</a>
      </Button>,
    );

    expect(screen.getByRole("link", { name: "Design system" })).toHaveAttribute(
      "data-slot",
      "button",
    );
  });
});

describe("Input", () => {
  it("links the label to the field and forwards props", () => {
    render(
      <div>
        <label htmlFor="email">Email</label>
        <Input id="email" type="email" placeholder="nama@perusahaan.com" />
      </div>,
    );

    const input = screen.getByLabelText("Email");

    expect(input).toHaveAttribute("type", "email");
    expect(input).toHaveAttribute("placeholder", "nama@perusahaan.com");
  });
});

describe("state components", () => {
  it("announces loading with role status and a screen reader label", () => {
    render(<LoadingState label="Memuat proyek" />);

    const status = screen.getByRole("status");

    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Memuat proyek");
  });

  it("renders an empty state with an action", () => {
    render(
      <EmptyState
        title="Belum ada proyek"
        description="Buat proyek pertama."
        action={<Button size="sm">Buat proyek</Button>}
      />,
    );

    expect(screen.getByText("Belum ada proyek")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buat proyek" })).toBeInTheDocument();
  });

  it("exposes error state as an alert and invokes retry", async () => {
    const onRetry = vi.fn();

    render(<ErrorState onRetry={onRetry} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledOnce();
  });
});
