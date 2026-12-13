import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BacklogPanel } from "@/components/workspace/sprints/backlog-panel";
import { SprintBoard } from "@/components/workspace/sprints/sprint-board";
import { SprintHeader } from "@/components/workspace/sprints/sprint-header";

import type { BacklogCard, SprintBoardData, WorkspaceSprint } from "@/lib/api/workspace";
import type { ReactNode } from "react";

import { renderWithIntl } from "./test-utils";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
}));

const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const sprintId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function sprint(overrides: Partial<WorkspaceSprint> = {}): WorkspaceSprint {
  return {
    id: sprintId,
    projectId,
    name: "Sprint 1",
    goal: "Ship sprint planning",
    startDate: "2026-12-14T00:00:00.000Z",
    endDate: "2026-12-20T00:00:00.000Z",
    status: "planned",
    cardCount: 3,
    createdById: "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    createdAt: "2026-12-13T00:00:00.000Z",
    updatedAt: "2026-12-13T00:00:00.000Z",
    ...overrides,
  };
}

function card(id: string, title: string, overrides: Partial<BacklogCard> = {}): BacklogCard {
  return {
    id,
    boardId: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    listId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    title,
    description: null,
    type: "story",
    position: "i",
    sprintId: null,
    backlogRank: "000000000001",
    completedAt: null,
    dueDate: null,
    createdById: null,
    createdAt: "2026-12-13T00:00:00.000Z",
    updatedAt: "2026-12-13T00:00:00.000Z",
    boardName: "Roadmap",
    listName: "Todo",
    ...overrides,
  };
}

describe("sprint planning components", () => {
  it("shows lifecycle actions for a planned sprint", () => {
    const onStart = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    renderWithIntl(
      <SprintHeader
        sprint={sprint()}
        canEdit
        onStart={onStart}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole("heading", { name: "Sprint 1" })).toBeVisible();
    expect(screen.getByText("Terencana")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Mulai" }));
    fireEvent.click(screen.getByRole("button", { name: "Ubah" }));
    fireEvent.click(screen.getByRole("button", { name: "Hapus" }));

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("hides lifecycle actions from viewers", () => {
    renderWithIntl(
      <SprintHeader
        sprint={sprint()}
        canEdit={false}
        onStart={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Mulai" })).toBeNull();
  });

  it("reorders and assigns backlog cards", () => {
    const onAssign = vi.fn();
    const onReorder = vi.fn();
    const cards = [
      card("af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", "First"),
      card("bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", "Second"),
    ];

    renderWithIntl(
      <BacklogPanel
        cards={cards}
        sprints={[sprint({ status: "active" })]}
        canEdit
        onAssign={onAssign}
        onReorder={onReorder}
      />,
    );

    const firstRow = screen.getByText("First").closest("li");
    const secondRow = screen.getByText("Second").closest("li");

    expect(firstRow).not.toBeNull();
    expect(secondRow).not.toBeNull();

    fireEvent.click(
      within(secondRow as HTMLElement).getByRole("button", { name: "Naikkan Second" }),
    );
    fireEvent.click(
      within(firstRow as HTMLElement).getByRole("button", { name: "Turunkan First" }),
    );

    expect(onReorder).toHaveBeenCalledWith(cards[1]?.id, 0);
    expect(onReorder).toHaveBeenCalledWith(cards[0]?.id, 1);

    fireEvent.change(within(firstRow as HTMLElement).getByLabelText("Sprint tujuan untuk First"), {
      target: { value: sprintId },
    });
    fireEvent.click(
      within(firstRow as HTMLElement).getByRole("button", { name: "Masukkan ke sprint" }),
    );

    expect(onAssign).toHaveBeenCalledWith(cards[0]?.id, sprintId);
  });

  it("renders only the active sprint scope on the sprint board", () => {
    const onMoveToBacklog = vi.fn();
    const board: SprintBoardData = {
      sprint: sprint({ status: "active" }),
      boards: [{ id: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", name: "Roadmap" }],
      lists: [
        {
          id: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
          boardId: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
          name: "Todo",
          position: "i",
          createdAt: "2026-12-13T00:00:00.000Z",
          updatedAt: "2026-12-13T00:00:00.000Z",
        },
      ],
      cards: [card("cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", "Sprint card")],
    };

    renderWithIntl(
      <SprintBoard board={board} canEdit members={[]} onMoveToBacklog={onMoveToBacklog} />,
    );

    expect(screen.getByRole("heading", { name: "Board sprint" })).toBeVisible();
    expect(screen.getByText("Sprint card")).toBeVisible();
    expect(screen.getByText("Story")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Backlog" }));

    expect(onMoveToBacklog).toHaveBeenCalledWith("cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e");
  });

  it("shows an empty state when the sprint has no cards", () => {
    const board: SprintBoardData = {
      sprint: sprint({ status: "active" }),
      boards: [],
      lists: [],
      cards: [],
    };

    renderWithIntl(<SprintBoard board={board} canEdit members={[]} onMoveToBacklog={vi.fn()} />);

    expect(screen.getByText("Sprint ini belum memiliki card")).toBeVisible();
  });
});
