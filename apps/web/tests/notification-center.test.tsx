import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WorkspaceNotification } from "@/lib/api/notifications";

const { push, toastError, markReadMutate, markAllMutate } = vi.hoisted(() => ({
  push: vi.fn(),
  toastError: vi.fn(),
  markReadMutate: vi.fn(),
  markAllMutate: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("sonner", () => ({
  toast: { error: toastError, success: vi.fn() },
}));

const state = vi.hoisted(() => ({
  unreadCount: 3,
  notifications: [] as WorkspaceNotification[],
  isLoading: false,
  isError: false,
  hasNextPage: false,
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({
    data: { membership: { organizationId: "org-1" }, session: { user: { id: "user-1" } } },
  }),
}));

vi.mock("@/lib/notifications/use-notifications", () => ({
  useUnreadNotificationCount: () => ({
    unreadCount: state.unreadCount,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useNotifications: () => ({
    notifications: state.notifications,
    unreadCount: state.unreadCount,
    isLoading: state.isLoading,
    isError: state.isError,
    error: null,
    refetch: vi.fn(),
    hasNextPage: state.hasNextPage,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }),
  useNotificationMutations: () => ({
    markRead: { mutate: markReadMutate, isPending: false },
    markAllRead: { mutate: markAllMutate, isPending: false },
  }),
}));

import { NotificationBell } from "@/components/notifications/notification-bell";

import { renderWithIntl } from "./test-utils";

function notification(overrides: Partial<WorkspaceNotification> = {}): WorkspaceNotification {
  return {
    id: "notification-1",
    type: "mention",
    title: "Anda disebut di Fix login",
    body: "Andi menyebut Anda dalam komentar.",
    data: { boardId: "board-1", cardId: "card-1" },
    readAt: null,
    createdAt: "2026-12-13T08:00:00.000Z",
    targetAvailable: true,
    ...overrides,
  };
}

describe("NotificationBell", () => {
  beforeEach(() => {
    push.mockClear();
    toastError.mockClear();
    markReadMutate.mockClear();
    markAllMutate.mockClear();
    state.unreadCount = 3;
    state.notifications = [notification()];
    state.isLoading = false;
    state.isError = false;
    state.hasNextPage = false;
  });

  it("shows the unread badge and announces the count", () => {
    renderWithIntl(<NotificationBell />);

    expect(screen.getByLabelText("Notifikasi, 3 belum dibaca")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("3 notifikasi belum dibaca")).toBeInTheDocument();
  });

  it("opens the center, filters, and marks all read", async () => {
    renderWithIntl(<NotificationBell />);

    await userEvent.click(screen.getByLabelText("Notifikasi, 3 belum dibaca"));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Notifikasi")).toBeInTheDocument();
    expect(within(dialog).getByText("Anda disebut di Fix login")).toBeInTheDocument();

    const unreadFilter = within(dialog).getByRole("button", { name: "Belum dibaca" });

    await userEvent.click(unreadFilter);
    expect(unreadFilter).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(dialog).getByRole("button", { name: "Tandai semua dibaca" }));
    expect(markAllMutate).toHaveBeenCalledTimes(1);
  });

  it("marks a notification read and opens its board", async () => {
    renderWithIntl(<NotificationBell />);

    await userEvent.click(screen.getByLabelText("Notifikasi, 3 belum dibaca"));
    await userEvent.click(screen.getByRole("button", { name: /Anda disebut di Fix login/ }));

    expect(markReadMutate).toHaveBeenCalledWith("notification-1");
    expect(push).toHaveBeenCalledWith("/boards/board-1");
  });

  it("explains when the target board or card is gone", async () => {
    state.notifications = [notification({ targetAvailable: false, data: {} })];

    renderWithIntl(<NotificationBell />);

    await userEvent.click(screen.getByLabelText("Notifikasi, 3 belum dibaca"));
    await userEvent.click(screen.getByRole("button", { name: /Anda disebut di Fix login/ }));

    expect(toastError).toHaveBeenCalledWith("Board atau card ini sudah tidak tersedia.");
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a loading state", async () => {
    state.notifications = [];
    state.isLoading = true;

    renderWithIntl(<NotificationBell />);
    await userEvent.click(screen.getByLabelText("Notifikasi, 3 belum dibaca"));

    expect(screen.getByText("Memuat notifikasi")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    state.notifications = [];

    renderWithIntl(<NotificationBell />);
    await userEvent.click(screen.getByLabelText("Notifikasi, 3 belum dibaca"));

    expect(screen.getByText("Belum ada notifikasi")).toBeInTheDocument();
  });

  it("shows a retryable error state", async () => {
    state.notifications = [];
    state.isError = true;

    renderWithIntl(<NotificationBell />);
    await userEvent.click(screen.getByLabelText("Notifikasi, 3 belum dibaca"));

    expect(screen.getByText("Gagal memuat notifikasi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
  });
});
