import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CardDetailDialog } from "@/components/workspace/card-details/card-detail-dialog";

import { renderWithIntl } from "./test-utils";

import type { CardDetail } from "@/lib/api/workspace";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  const mutation = () => ({
    mutateAsync: vi.fn(async () => ({})),
    isPending: false,
  });

  return {
    card: {
      id: "card-1",
      boardId: "board-1",
      listId: "list-1",
      title: "Write tests",
      description: "## Goal\n\nShip **safely**.",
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
      customFields: [] as [],
    },
    updateCard: mutation(),
    setAssignees: mutation(),
    setCustomFieldValue: mutation(),
    clearCustomFieldValue: mutation(),
    createLabel: mutation(),
    updateLabel: mutation(),
    deleteLabel: mutation(),
    assignLabel: mutation(),
    unassignLabel: mutation(),
    createChecklistItem: mutation(),
    updateChecklistItem: mutation(),
    deleteChecklistItem: mutation(),
    moveChecklistItem: mutation(),
    createSubtask: mutation(),
    updateSubtask: mutation(),
    deleteSubtask: mutation(),
  };
});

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
    card: mocks.card,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBoardLabels: () => ({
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
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCardDetailMutations: () => mocks,
}));

const card = mocks.card as CardDetail;

function renderDialog({
  canEdit = true,
  onOpenChange = vi.fn(),
}: {
  canEdit?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  renderWithIntl(
    <CardDetailDialog
      cardId={card.id}
      boardId={card.boardId}
      canEdit={canEdit}
      members={[
        {
          userId: "user-1",
          email: "member@example.com",
          name: "Member",
          organizationRole: "member",
          overrideRole: null,
          effectiveRole: "member",
          source: "organization",
        },
      ]}
      open
      onOpenChange={onOpenChange}
    />,
  );

  return { onOpenChange };
}

describe("CardDetailDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the card title and description", () => {
    renderDialog();

    expect(screen.getByLabelText("Judul card")).toHaveValue("Write tests");
    expect(screen.getByLabelText("Deskripsi")).toHaveValue("## Goal\n\nShip **safely**.");
    expect(screen.getByText("0 dari 0 selesai")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simpan perubahan" })).toBeDisabled();
  });

  it("saves edited title and description", async () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Judul card"), {
      target: { value: "  Updated title  " },
    });
    fireEvent.change(screen.getByLabelText("Deskripsi"), {
      target: { value: "New **body**" },
    });

    const save = screen.getByRole("button", { name: "Simpan perubahan" });

    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() => {
      expect(mocks.updateCard.mutateAsync).toHaveBeenCalledWith({
        title: "Updated title",
        description: "New **body**",
      });
    });
  });

  it("asks for confirmation before closing with unsaved changes", () => {
    const { onOpenChange } = renderDialog();

    fireEvent.change(screen.getByLabelText("Judul card"), {
      target: { value: "Changed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));

    expect(screen.getByText("Buang perubahan yang belum disimpan?")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps the dialog open when editing is cancelled", () => {
    const { onOpenChange } = renderDialog();

    fireEvent.change(screen.getByLabelText("Judul card"), {
      target: { value: "Changed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    fireEvent.click(screen.getByRole("button", { name: "Buang perubahan" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("uses read-only fields for viewers", () => {
    renderDialog({ canEdit: false });

    expect(screen.getByLabelText("Judul card")).toHaveAttribute("readonly");
    expect(screen.getByText("Anda hanya memiliki akses baca ke card ini.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan perubahan" })).not.toBeInTheDocument();
  });
});
