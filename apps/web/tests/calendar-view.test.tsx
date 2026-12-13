import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarView } from "@/components/workspace/views/calendar-view";

import { renderWithIntl } from "./test-utils";

import type { ViewListCard } from "@/lib/api/workspace";
import type { ViewFilters } from "@/lib/views/filters";
import type { ReactNode } from "react";

const state = vi.hoisted(() => ({
  replace: vi.fn(),
  calendar: {
    calendar: {
      timezone: "Asia/Jakarta",
      from: "2026-12-01",
      to: "2026-12-31",
      days: [] as Array<{ date: string; cards: ViewListCard[] }>,
    },
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  project: {
    project: {
      id: "project-1",
      name: "Website",
      key: "WEB",
      description: null,
      archivedAt: null,
      isFavorite: false,
      createdById: "user-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    session: { user: { id: "user-1" } },
    membership: { organizationId: "org-1", role: "admin" },
    isLoading: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  meta: {
    members: [
      {
        userId: "user-1",
        email: "admin@example.com",
        name: "Admin",
        organizationRole: "admin",
        overrideRole: null,
        effectiveRole: "admin",
        source: "admin_bypass",
      },
    ],
    labels: [],
    customFields: [],
    isLoading: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ replace: state.replace, push: vi.fn() }),
  usePathname: () => "/projects/project-1/views/calendar",
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useProject: () => state.project,
}));

vi.mock("@/lib/views/use-views", () => ({
  useViewFilters: () => state.meta,
  useCalendarView: () => state.calendar,
}));

vi.mock("@/components/workspace/card-details/card-detail-dialog", () => ({
  CardDetailDialog: ({ cardId }: { cardId: string }) => (
    <div data-testid="card-dialog">{cardId}</div>
  ),
}));

const filters: ViewFilters = { assignee: [], label: [], custom: {} };

function card(overrides: Partial<ViewListCard> = {}): ViewListCard {
  return {
    id: "card-1",
    title: "Alpha",
    boardId: "board-1",
    boardName: "Board",
    listId: "list-1",
    listName: "Todo",
    type: "task",
    dueDate: "2026-12-10T16:59:59.000Z",
    completedAt: null,
    updatedAt: "2026-12-10T12:00:00.000Z",
    assignees: [],
    labels: [],
    customFields: [],
    ...overrides,
  };
}

function renderView() {
  renderWithIntl(
    <CalendarView projectId="project-1" initialFilters={filters} initialMonth="2026-12" />,
  );
}

describe("CalendarView", () => {
  beforeEach(() => {
    state.calendar.calendar.days = [];
    state.calendar.isLoading = false;
    state.calendar.isFetching = false;
    state.calendar.isError = false;
    state.calendar.error = null;
    state.meta.isLoading = false;
    vi.clearAllMocks();
  });

  it("renders cards on their due date in the month grid and mobile agenda", async () => {
    state.calendar.calendar.days = [
      { date: "2026-12-10", cards: [card()] },
      { date: "2026-12-11", cards: [] },
    ];

    renderView();

    expect(screen.getByRole("heading", { name: "Desember 2026" })).toBeInTheDocument();

    const cell = screen.getByRole("gridcell", { name: /10 Desember 2026/ });
    expect(within(cell).getByText("Alpha")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Agenda" })).toBeInTheDocument();
    const openButtons = screen.getAllByRole("button", { name: "Buka Alpha" });
    expect(openButtons).toHaveLength(2);

    await userEvent.click(openButtons[0]!);
    expect(screen.getByTestId("card-dialog")).toHaveTextContent("card-1");
  });

  it("navigates to the next month and keeps filters in the URL", async () => {
    state.calendar.calendar.days = [{ date: "2026-12-10", cards: [card()] }];

    renderWithIntl(
      <CalendarView
        projectId="project-1"
        initialFilters={{ assignee: ["user-1"], label: [], custom: {} }}
        initialMonth="2026-12"
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Bulan berikutnya" }));

    expect(state.replace).toHaveBeenCalledWith(
      "/projects/project-1/views/calendar?assignee=user-1&month=2027-01",
      { scroll: false },
    );
    expect(screen.getByText("Menampilkan Januari 2027.")).toBeInTheDocument();
  });

  it("shows an empty state when the month has no cards", () => {
    state.calendar.calendar.days = [
      { date: "2026-12-10", cards: [] },
      { date: "2026-12-11", cards: [] },
    ];

    renderView();

    expect(screen.getByText("Belum ada card bertenggat bulan ini")).toBeInTheDocument();
  });

  it("shows loading and retryable error states", async () => {
    state.calendar.isLoading = true;

    const { unmount } = renderWithIntl(
      <CalendarView projectId="project-1" initialFilters={filters} initialMonth="2026-12" />,
    );

    expect(screen.getByText("Memuat card kalender")).toBeInTheDocument();
    unmount();

    state.calendar.isLoading = false;
    state.calendar.isError = true;

    renderView();

    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat kalender");

    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(state.calendar.refetch).toHaveBeenCalled();
  });
});
