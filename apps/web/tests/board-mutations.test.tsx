import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { moveCard as moveCardRequest, workspaceKeys } from "@/lib/api/workspace";
import { useBoardMutations } from "@/lib/board/use-board";

import type { BoardSnapshot } from "@/lib/api/workspace";
import type { ReactNode } from "react";

const { moveCardMock } = vi.hoisted(() => ({ moveCardMock: vi.fn() }));

vi.mock("@/lib/api/workspace", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/workspace")>();

  return { ...actual, moveCard: moveCardMock };
});

const board = {
  id: "board-1",
  projectId: "project-1",
  name: "Roadmap",
  description: null,
  backgroundPreset: "ocean" as const,
  archivedAt: null,
  isFavorite: false,
  createdById: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function snapshot(): BoardSnapshot {
  return {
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
        dueDate: null,
        createdById: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ],
  };
}

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const key = workspaceKeys.boardSnapshot(board.id);
  const initial = snapshot();

  queryClient.setQueryData(key, initial);

  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  const hook = renderHook(() => useBoardMutations("org-1", board.id), { wrapper: Wrapper });

  return { queryClient, key, initial, hook };
}

describe("useBoardMutations moveCard", () => {
  it("applies the optimistic move and rolls back when the request fails", async () => {
    moveCardMock.mockRejectedValueOnce(new Error("boom"));

    const { queryClient, key, initial, hook } = setup();

    await act(async () => {
      await expect(
        hook.result.current.moveCard.mutateAsync({
          cardId: "card-a",
          listId: "list-b",
          beforeId: null,
          afterId: null,
        }),
      ).rejects.toThrow("boom");
    });

    expect(queryClient.getQueryData<BoardSnapshot>(key)).toEqual(initial);
    expect(moveCardRequest).toHaveBeenCalledWith("org-1", "card-a", {
      listId: "list-b",
      beforeId: null,
      afterId: null,
    });
  });

  it("shows the optimistic position before the server responds", async () => {
    let resolveRequest: ((value: unknown) => void) | undefined;
    moveCardMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    const { queryClient, key, hook } = setup();
    let pending: Promise<unknown> | undefined;

    act(() => {
      pending = hook.result.current.moveCard.mutateAsync({
        cardId: "card-a",
        listId: "list-b",
        beforeId: null,
        afterId: null,
      });
    });

    await waitFor(() => {
      const data = queryClient.getQueryData<BoardSnapshot>(key);

      expect(data?.cards.find((card) => card.id === "card-a")?.listId).toBe("list-b");
    });

    await act(async () => {
      resolveRequest?.({
        id: "card-a",
        boardId: board.id,
        listId: "list-b",
        title: "First card",
        description: null,
        position: "bb",
        dueDate: null,
        createdById: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      });
      await pending;
    });
  });
});
