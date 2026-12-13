import { fireEvent, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";

import { BoardCanvas } from "@/components/workspace/board/board-canvas";

import type { BoardMutations } from "@/lib/board/use-board";
import type { BoardSnapshot } from "@/lib/api/workspace";
import type { ReactNode } from "react";

import { renderWithIntl } from "./test-utils";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));

const board = {
  id: "board-1",
  projectId: "project-1",
  name: "Roadmap",
  description: "Quarterly plan",
  backgroundPreset: "ocean" as const,
  archivedAt: null,
  isFavorite: false,
  createdById: "user-1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const snapshot: BoardSnapshot = {
  board,
  version: "2026-01-01T00:00:00.000Z",
  lists: [
    {
      id: "list-a",
      boardId: board.id,
      name: "Todo",
      position: "a",
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "list-b",
      boardId: board.id,
      name: "Doing",
      position: "b",
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  cards: [
    {
      id: "card-a",
      boardId: board.id,
      listId: "list-a",
      title: "First card",
      description: null,
      position: "a",
      dueDate: "2026-02-01T00:00:00.000Z",
      createdById: "user-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "card-b",
      boardId: board.id,
      listId: "list-a",
      title: "Second card",
      description: null,
      position: "b",
      dueDate: null,
      createdById: "user-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "card-c",
      boardId: board.id,
      listId: "list-b",
      title: "Third card",
      description: null,
      position: "a",
      dueDate: null,
      createdById: "user-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

function mutation() {
  return { mutateAsync: vi.fn(async () => ({})), isPending: false, variables: undefined };
}

function mutations(): BoardMutations {
  return {
    moveCard: mutation(),
    moveList: mutation(),
    createList: mutation(),
    updateList: mutation(),
    archiveList: mutation(),
    createCard: mutation(),
    updateCard: mutation(),
    deleteCard: mutation(),
  } as unknown as BoardMutations;
}

describe("BoardCanvas", () => {
  it("renders lists, cards, and creation controls for editors", () => {
    renderWithIntl(<BoardCanvas snapshot={snapshot} canEdit mutations={mutations()} />);

    expect(screen.getByRole("region", { name: "Area board" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Todo" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Doing" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Card First card" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Card Second card" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Tambah card" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Shortcut keyboard" })).toBeInTheDocument();
    expect(screen.getByText("3 card")).toBeInTheDocument();
  });

  it("hides editing controls from viewers", () => {
    renderWithIntl(<BoardCanvas snapshot={snapshot} canEdit={false} mutations={mutations()} />);

    expect(screen.queryByRole("button", { name: "Tambah card" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aksi untuk list Todo" })).not.toBeInTheDocument();
  });

  it("moves a focused card to the next list with the keyboard move mode", async () => {
    const boardMutations = mutations();

    renderWithIntl(<BoardCanvas snapshot={snapshot} canEdit mutations={boardMutations} />);

    const card = screen.getByRole("group", { name: "Card First card" });

    card.focus();
    fireEvent.keyDown(card, { key: "m" });
    expect(screen.getByText(/Pindah First card/)).toBeInTheDocument();

    fireEvent.keyDown(card, { key: "ArrowRight" });
    fireEvent.keyDown(card, { key: "Enter" });

    await waitFor(() => {
      expect(boardMutations.moveCard.mutateAsync).toHaveBeenCalledWith({
        cardId: "card-a",
        listId: "list-b",
        beforeId: null,
        afterId: "card-c",
      });
    });
  });

  it("cancels keyboard move mode with Escape", () => {
    const boardMutations = mutations();

    renderWithIntl(<BoardCanvas snapshot={snapshot} canEdit mutations={boardMutations} />);

    const card = screen.getByRole("group", { name: "Card First card" });

    card.focus();
    fireEvent.keyDown(card, { key: "m" });
    fireEvent.keyDown(card, { key: "ArrowRight" });
    fireEvent.keyDown(card, { key: "Escape" });
    fireEvent.keyDown(card, { key: "Enter" });

    expect(boardMutations.moveCard.mutateAsync).not.toHaveBeenCalled();
    expect(screen.queryByText(/Pindah First card/)).not.toBeInTheDocument();
  });

  it("moves focus between cards and adjacent lists with arrow keys", () => {
    renderWithIntl(<BoardCanvas snapshot={snapshot} canEdit mutations={mutations()} />);

    const first = screen.getByRole("group", { name: "Card First card" });
    const second = screen.getByRole("group", { name: "Card Second card" });
    const third = screen.getByRole("group", { name: "Card Third card" });

    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);

    third.focus();
    fireEvent.keyDown(third, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(first);
  });

  it("has no detectable axe violations", async () => {
    const { container } = renderWithIntl(
      <BoardCanvas snapshot={snapshot} canEdit mutations={mutations()} />,
    );
    const results = await axe.run(container, {
      rules: {
        region: { enabled: false },
      },
    });

    expect(results.violations).toEqual([]);
  });
});
