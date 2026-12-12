import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PresenceAvatars } from "@/components/realtime/presence-avatars";
import { RealtimeStatusBanner } from "@/components/realtime/realtime-status-banner";

import { renderWithIntl } from "./test-utils";

import type { PresenceUser } from "@/lib/realtime/realtime";

function user(index: number): PresenceUser {
  return {
    userId: `user-${index}`,
    name: index === 0 ? "Andi Pratama" : `Member ${index}`,
    email: `member${index}@example.com`,
    joinedAt: `2026-01-01T00:00:0${index}.000Z`,
    lastSeenAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("PresenceAvatars", () => {
  it("limits visible avatars and announces the total", () => {
    const users = Array.from({ length: 7 }, (_, index) => user(index));

    renderWithIntl(<PresenceAvatars users={users} currentUserId="user-0" />);

    expect(screen.getByText("AP")).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.getByLabelText("Andi Pratama (you)")).toBeInTheDocument();
    expect(screen.getByText("7 pengguna sedang melihat")).toBeInTheDocument();
  });

  it("shows the current user label in English", () => {
    renderWithIntl(<PresenceAvatars users={[user(0)]} currentUserId="user-0" />, {
      locale: "en",
    });

    expect(screen.getByLabelText("Andi Pratama (you)")).toBeInTheDocument();
  });
});

describe("RealtimeStatusBanner", () => {
  it("renders nothing while connected", () => {
    const { container } = renderWithIntl(
      <RealtimeStatusBanner state="connected" onRetry={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("explains polling fallback and retries", async () => {
    const onRetry = vi.fn();

    renderWithIntl(<RealtimeStatusBanner state="polling" onRetry={onRetry} />);

    expect(screen.getByText(/12 detik/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Sambungkan ulang" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
