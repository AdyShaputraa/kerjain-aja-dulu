import { fireEvent, screen } from "@testing-library/react";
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

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();

  return {
    ...actual,
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  };
});

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({
    data: {
      membership: { organizationId: "org-1", role: "member" },
      session: { user: { id: "user-1", name: "Member", email: "member@example.com" } },
    },
  }),
}));

vi.mock("@/lib/board/use-collaboration", () => ({
  useCardComments: () => ({
    comments: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCommentMutations: () => ({
    createComment: { mutateAsync: vi.fn(), isPending: false },
    updateComment: { mutateAsync: vi.fn(), isPending: false },
    deleteComment: { mutateAsync: vi.fn(), isPending: false },
  }),
  useCardAttachments: () => ({
    attachments: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCardActivities: () => ({
    activities: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }),
}));

vi.mock("@/lib/board/use-card-details", () => ({
  useCardDetail: () => ({
    card: {
      id: "card-a",
      boardId: "board-1",
      listId: "list-a",
      title: "First card",
      description: "Card **body**",
      position: "a",
      dueDate: null,
      parentCardId: null,
      isSubtask: false,
      completedAt: null,
      createdById: "user-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      labels: [],
      assignees: [],
      checklistItems: [],
      subtasks: [],
      customFields: [],
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBoardLabels: () => ({
    labels: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCardDetailMutations: () => ({
    updateCard: { mutateAsync: vi.fn(), isPending: false },
    setAssignees: { mutateAsync: vi.fn(), isPending: false },
    setCustomFieldValue: { mutateAsync: vi.fn(), isPending: false, variables: undefined },
    clearCustomFieldValue: { mutateAsync: vi.fn(), isPending: false, variables: undefined },
    createLabel: { mutateAsync: vi.fn(), isPending: false },
    updateLabel: { mutateAsync: vi.fn(), isPending: false },
    deleteLabel: { mutateAsync: vi.fn(), isPending: false },
    assignLabel: { mutateAsync: vi.fn(), isPending: false },
    unassignLabel: { mutateAsync: vi.fn(), isPending: false },
    createChecklistItem: { mutateAsync: vi.fn(), isPending: false },
    updateChecklistItem: { mutateAsync: vi.fn(), isPending: false },
    deleteChecklistItem: { mutateAsync: vi.fn(), isPending: false },
    moveChecklistItem: { mutateAsync: vi.fn(), isPending: false },
    createSubtask: { mutateAsync: vi.fn(), isPending: false },
    updateSubtask: { mutateAsync: vi.fn(), isPending: false },
    deleteSubtask: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

const snapshot: BoardSnapshot = {
  board: {
    id: "board-1",
    projectId: "project-1",
    name: "Roadmap",
    description: null,
    backgroundPreset: "ocean",
    archivedAt: null,
    isFavorite: false,
    createdById: "user-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  version: "2026-01-01T00:00:00.000Z",
  lists: [
    {
      id: "list-a",
      boardId: "board-1",
      name: "Todo",
      position: "a",
      archivedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  cards: [
    {
      id: "card-a",
      boardId: "board-1",
      listId: "list-a",
      title: "First card",
      description: null,
      position: "a",
      dueDate: null,
      createdById: "user-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

function mutations(): BoardMutations {
  const mutation = () => ({
    mutateAsync: vi.fn(async () => ({})),
    isPending: false,
    variables: undefined,
  });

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

describe("BoardCanvas card details", () => {
  it("opens the card detail dialog from a card", () => {
    renderWithIntl(<BoardCanvas snapshot={snapshot} canEdit mutations={mutations()} />);

    fireEvent.click(screen.getByRole("button", { name: "Buka card First card" }));

    expect(screen.getByLabelText("Judul card")).toHaveValue("First card");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue("Card **body**");
  });
});
