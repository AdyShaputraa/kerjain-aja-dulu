import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CommentThread } from "@/components/workspace/card-details/comment-thread";

import { renderWithIntl } from "./test-utils";

const mocks = vi.hoisted(() => ({
  comments: [
    {
      id: "comment-1",
      cardId: "card-1",
      author: { id: "user-1", name: "Andi", email: "andi@example.com" },
      body: "Existing comment",
      mentions: [],
      createdAt: "2026-12-12T10:00:00.000Z",
      updatedAt: "2026-12-12T10:00:00.000Z",
    },
  ],
  create: vi.fn(async () => ({
    id: "comment-2",
    cardId: "card-1",
    author: { id: "user-1", name: "Andi", email: "andi@example.com" },
    body: "Halo @Viewer please",
    mentions: ["user-2"],
    createdAt: "2026-12-12T11:00:00.000Z",
    updatedAt: "2026-12-12T11:00:00.000Z",
  })),
  update: vi.fn(),
  remove: vi.fn(async () => undefined),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({
    data: { membership: { organizationId: "org-1" } },
  }),
}));

vi.mock("@/lib/board/use-collaboration", () => ({
  useCardComments: () => ({
    comments: mocks.comments,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useCommentMutations: () => ({
    createComment: { mutateAsync: mocks.create, isPending: false },
    updateComment: { mutateAsync: mocks.update, isPending: false },
    deleteComment: { mutateAsync: mocks.remove, isPending: false },
  }),
}));

const members = [
  {
    userId: "user-1",
    email: "andi@example.com",
    name: "Andi",
    organizationRole: "member" as const,
    overrideRole: null,
    effectiveRole: "member" as const,
    source: "organization" as const,
  },
  {
    userId: "user-2",
    email: "viewer@example.com",
    name: "Viewer",
    organizationRole: "viewer" as const,
    overrideRole: null,
    effectiveRole: "viewer" as const,
    source: "organization" as const,
  },
];

function renderThread() {
  renderWithIntl(
    <CommentThread
      cardId="card-1"
      currentUser={{ id: "user-1", name: "Andi", email: "andi@example.com" }}
      canComment
      canModerate={false}
      members={members}
    />,
  );
}

describe("CommentThread", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the existing thread", () => {
    renderThread();

    expect(screen.getByText("Existing comment")).toBeInTheDocument();
    expect(screen.getByText("Andi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kirim komentar" })).toBeDisabled();
  });

  it("inserts a mention from the autocomplete and submits it", async () => {
    renderThread();

    const composer = screen.getByRole("textbox");

    fireEvent.change(composer, { target: { value: "Halo @Vi" } });
    expect(screen.getByRole("option", { name: /Viewer/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: /Viewer/ }));
    expect(composer).toHaveValue("Halo @Viewer ");

    fireEvent.change(composer, { target: { value: "Halo @Viewer please" } });
    fireEvent.click(screen.getByRole("button", { name: "Kirim komentar" }));

    await waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith({
        input: { body: "Halo @Viewer please", mentions: ["user-2"] },
        author: { id: "user-1", name: "Andi", email: "andi@example.com" },
      });
    });
  });

  it("keeps the draft when sending fails", async () => {
    mocks.create.mockRejectedValueOnce(new Error("offline"));
    renderThread();

    const composer = screen.getByRole("textbox");

    fireEvent.change(composer, { target: { value: "Draft message" } });
    fireEvent.click(screen.getByRole("button", { name: "Kirim komentar" }));

    await screen.findByText("Terjadi kesalahan. Coba lagi.");
    expect(composer).toHaveValue("Draft message");
  });

  it("asks for confirmation before deleting a comment", async () => {
    renderThread();

    fireEvent.click(screen.getByRole("button", { name: "Hapus" }));
    expect(screen.getByText("Hapus komentar ini?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hapus komentar" }));

    await waitFor(() => {
      expect(mocks.remove).toHaveBeenCalledWith("comment-1");
    });
  });
});
