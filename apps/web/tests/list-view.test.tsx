import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ListView } from "@/components/workspace/views/list-view";

import { renderWithIntl } from "./test-utils";

import type { ViewListCard } from "@/lib/api/workspace";
import type { ViewFilters, ViewSortState } from "@/lib/views/filters";
import type { ReactNode } from "react";

const state = vi.hoisted(() => ({
  replace: vi.fn(),
  list: {
    cards: [] as ViewListCard[],
    total: 0,
    isLoading: false,
    isFetching: false,
    isError: false,
    error: null as unknown,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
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
  usePathname: () => "/projects/project-1/views/list",
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useProject: () => state.project,
}));

vi.mock("@/lib/views/use-views", () => ({
  useViewFilters: () => state.meta,
  useListView: () => state.list,
}));

vi.mock("@/components/workspace/card-details/card-detail-dialog", () => ({
  CardDetailDialog: ({ cardId }: { cardId: string }) => (
    <div data-testid="card-dialog">{cardId}</div>
  ),
}));

const filters: ViewFilters = { assignee: [], label: [], custom: {} };
const sort: ViewSortState = { sort: "updated_at", direction: "desc" };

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
    assignees: [{ userId: "user-1", name: "Andi", email: "andi@example.com" }],
    labels: [
      {
        id: "label-1",
        boardId: "board-1",
        name: "Bug",
        color: "red",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    customFields: [],
    ...overrides,
  };
}

function renderView() {
  renderWithIntl(<ListView projectId="project-1" initialFilters={filters} initialSort={sort} />);
}

describe("ListView", () => {
  beforeEach(() => {
    state.list.cards = [];
    state.list.total = 0;
    state.list.isLoading = false;
    state.list.isFetching = false;
    state.list.isError = false;
    state.list.error = null;
    state.list.hasNextPage = false;
    state.list.isFetchingNextPage = false;
    state.meta.isLoading = false;
    state.meta.isError = false;
    state.meta.error = null;
    vi.clearAllMocks();
  });

  it("renders cards and changes sorting through the URL", async () => {
    state.list.cards = [card()];
    state.list.total = 1;

    renderView();

    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Board · Todo")).toBeInTheDocument();
    expect(screen.getByText("Andi")).toBeInTheDocument();
    expect(screen.getByText("Bug")).toBeInTheDocument();
    expect(screen.getByText("Terbuka")).toBeInTheDocument();

    const updatedHeader = screen.getByRole("columnheader", { name: "Diperbarui" });
    expect(updatedHeader).toHaveAttribute("aria-sort", "descending");

    await userEvent.click(screen.getByRole("button", { name: "Urutkan berdasarkan Card" }));

    await waitFor(() => {
      expect(state.replace).toHaveBeenCalledWith(
        "/projects/project-1/views/list?sort=title&dir=asc",
        { scroll: false },
      );
    });
    expect(screen.getByText("Diurutkan berdasarkan Card.")).toBeInTheDocument();
  });

  it("opens a card and loads the next page", async () => {
    state.list.cards = [card()];
    state.list.total = 2;
    state.list.hasNextPage = true;

    renderView();

    await userEvent.click(screen.getByRole("button", { name: "Alpha" }));
    expect(screen.getByTestId("card-dialog")).toHaveTextContent("card-1");

    await userEvent.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
    expect(state.list.fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("shows a filtered empty state with a clear action", async () => {
    state.list.cards = [];
    state.list.total = 0;

    renderWithIntl(
      <ListView
        projectId="project-1"
        initialFilters={{ assignee: ["user-1"], label: [], custom: {} }}
        initialSort={sort}
      />,
    );

    expect(screen.getByText("Tidak ada card yang cocok")).toBeInTheDocument();

    const clearButtons = screen.getAllByRole("button", { name: "Hapus filter" });
    await userEvent.click(clearButtons[clearButtons.length - 1]!);
    expect(state.replace).toHaveBeenCalledWith("/projects/project-1/views/list", {
      scroll: false,
    });
  });

  it("shows loading and retryable error states", async () => {
    state.list.isLoading = true;

    const { unmount } = renderWithIntl(
      <ListView projectId="project-1" initialFilters={filters} initialSort={sort} />,
    );

    expect(screen.getByText("Memuat card")).toBeInTheDocument();
    unmount();

    state.list.isLoading = false;
    state.list.isError = true;
    state.list.total = 0;

    renderView();

    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat card");

    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(state.list.refetch).toHaveBeenCalled();
  });
});
