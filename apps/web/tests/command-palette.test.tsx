import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SearchResult } from "@/lib/api/search";

const { push, refetch } = vi.hoisted(() => ({
  push: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({
    data: { membership: { organizationId: "org-1" } },
  }),
}));

const state = vi.hoisted(() => ({
  results: [] as SearchResult[],
  isLoading: false,
  isError: false,
}));

vi.mock("@/lib/search/use-search", () => ({
  useGlobalSearch: () => ({
    results: state.results,
    isLoading: state.isLoading,
    isFetching: false,
    isError: state.isError,
    error: null,
    refetch,
  }),
}));

import { CommandPalette } from "@/components/search/command-palette";

import { renderWithIntl } from "./test-utils";

function result(overrides: Partial<SearchResult> = {}): SearchResult {
  return {
    id: "project-1",
    type: "project",
    title: "Alpha Project",
    description: "Rencana alpha",
    projectId: "project-1",
    projectName: "Alpha Project",
    boardId: null,
    boardName: null,
    updatedAt: "2026-12-13T08:00:00.000Z",
    ...overrides,
  };
}

const results: SearchResult[] = [
  result(),
  result({
    id: "board-1",
    type: "board",
    title: "Alpha Board",
    description: null,
    boardId: "board-1",
    boardName: "Alpha Board",
  }),
  result({
    id: "card-1",
    type: "card",
    title: "Alpha Card",
    description: "Detail alpha",
    boardId: "board-1",
    boardName: "Alpha Board",
  }),
];

describe("CommandPalette", () => {
  beforeEach(() => {
    push.mockClear();
    refetch.mockClear();
    state.results = results;
    state.isLoading = false;
    state.isError = false;
  });

  it("opens with Ctrl+K and shows grouped results after the debounce", async () => {
    renderWithIntl(<CommandPalette />);

    await userEvent.keyboard("{Control>}k{/Control}");

    const input = screen.getByRole("combobox", { name: "Kata kunci pencarian" });

    await userEvent.type(input, "alpha");

    await waitFor(() => {
      expect(screen.getAllByText("Project").length).toBeGreaterThan(0);
    });

    expect(screen.getAllByText("Board").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("Alpha Project");
    expect(screen.getByText("3 hasil")).toBeInTheDocument();
  });

  it("moves with arrows and opens the selected result with Enter", async () => {
    renderWithIntl(<CommandPalette />);

    await userEvent.click(screen.getByRole("button", { name: "Cari di ruang kerja" }));
    await userEvent.type(screen.getByRole("combobox", { name: "Kata kunci pencarian" }), "alpha");

    await waitFor(() =>
      expect(screen.getAllByRole("option")[0]).toHaveTextContent("Alpha Project"),
    );

    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(push).toHaveBeenCalledWith("/boards/board-1");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows the minimum character hint for short queries", async () => {
    renderWithIntl(<CommandPalette />);

    await userEvent.click(screen.getByRole("button", { name: "Cari di ruang kerja" }));

    expect(screen.getByText("Ketik minimal 2 karakter untuk mencari.")).toBeInTheDocument();
  });

  it("closes with Escape and keeps an error retry inside the palette", async () => {
    state.isError = true;
    state.results = [];

    renderWithIntl(<CommandPalette />);

    await userEvent.click(screen.getByRole("button", { name: "Cari di ruang kerja" }));
    await userEvent.type(screen.getByRole("combobox", { name: "Kata kunci pencarian" }), "alpha");

    await waitFor(() => expect(screen.getByText("Pencarian gagal")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(refetch).toHaveBeenCalledTimes(1);

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
