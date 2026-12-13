import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/client";

import type { AnchorHTMLAttributes, ReactNode } from "react";

const {
  useProjects,
  useProjectBoards,
  useBoard,
  useBoardSnapshot,
  useBoardMutations,
  useProject,
  useProjectAccess,
  useWorkspaceMutations,
  toastSuccess,
} = vi.hoisted(() => ({
  useProjects: vi.fn(),
  useProjectBoards: vi.fn(),
  useBoard: vi.fn(),
  useBoardSnapshot: vi.fn(),
  useBoardMutations: vi.fn(),
  useProject: vi.fn(),
  useProjectAccess: vi.fn(),
  useWorkspaceMutations: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useProjects,
  useProjectBoards,
  useBoard,
  useProject,
  useProjectAccess,
  useWorkspaceMutations,
  useWorkspaceSession: () => ({
    data: {
      membership: { organizationId: "org-1", role: "member" },
      session: { user: { id: "user-1" } },
    },
    isLoading: false,
    isError: false,
    error: null,
  }),
  BOARD_BACKGROUND_CLASSES: {
    ocean: "bg-ocean",
    sunset: "bg-sunset",
    forest: "bg-forest",
    plum: "bg-plum",
    slate: "bg-slate",
    sand: "bg-sand",
  },
}));

vi.mock("@/lib/board/use-card-details", () => ({
  useBoardLabels: () => ({
    labels: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/custom-fields/use-custom-fields", () => ({
  useProjectCustomFields: () => ({
    customFields: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/lib/board/use-board", () => ({
  useBoardSnapshot,
  useBoardMutations,
}));

vi.mock("@/lib/realtime/use-board-realtime", () => ({
  useBoardRealtime: () => ({
    presence: [],
    state: "connected",
    retry: vi.fn(),
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: vi.fn() },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));

import { BoardView } from "@/components/workspace/board-view";
import { ProjectBoardsView } from "@/components/workspace/project-boards-view";
import { ProjectsView } from "@/components/workspace/projects-view";

import { renderWithIntl } from "./test-utils";

const membership = {
  id: "membership-member",
  organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
  organizationName: "Acme",
  organizationSlug: "acme",
  role: "member" as const,
  status: "active" as const,
};

const project = {
  id: "project-1",
  name: "Website",
  key: "WEB",
  description: "Public site",
  archivedAt: null,
  isFavorite: false,
  createdById: "user-member",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const board = {
  id: "board-1",
  projectId: project.id,
  name: "Roadmap",
  description: "Quarterly plan",
  backgroundPreset: "ocean" as const,
  archivedAt: null,
  isFavorite: false,
  createdById: "user-member",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function mutation() {
  return { mutateAsync: vi.fn(), isPending: false, variables: undefined };
}

function workspaceMutations() {
  return {
    createProject: mutation(),
    updateProject: mutation(),
    archiveProject: mutation(),
    favoriteProject: mutation(),
    createBoard: mutation(),
    updateBoard: mutation(),
    archiveBoard: mutation(),
    favoriteBoard: mutation(),
  };
}

function boardMutations() {
  return {
    moveCard: mutation(),
    moveList: mutation(),
    createList: mutation(),
    updateList: mutation(),
    archiveList: mutation(),
    createCard: mutation(),
    updateCard: mutation(),
    deleteCard: mutation(),
  };
}

function emptySnapshot(overrides: Record<string, unknown> = {}) {
  return {
    board,
    lists: [],
    cards: [],
    version: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function result(overrides: Record<string, unknown> = {}) {
  return {
    session: { user: { id: "user-member" }, memberships: [membership] },
    membership,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe("ProjectsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceMutations.mockReturnValue(workspaceMutations());
    useProject.mockReturnValue(result({ project }));
  });

  it("announces loading with a status role", () => {
    useProjects.mockReturnValue(result({ isLoading: true, projects: [] }));

    renderWithIntl(<ProjectsView />);

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  });

  it("renders projects and navigates to the project page", () => {
    useProjects.mockReturnValue(result({ projects: [project] }));

    renderWithIntl(<ProjectsView />);

    expect(screen.getByRole("heading", { name: "Proyek", level: 1 })).toBeInTheDocument();
    const grid = screen.getByRole("list");
    const link = within(grid).getByRole("link", { name: "Buka proyek Website" });

    expect(link).toHaveAttribute("href", "/projects/project-1");
    expect(within(grid).getByText("WEB")).toBeInTheDocument();
    expect(within(grid).getByText("Public site")).toBeInTheDocument();
  });

  it("switches between active and archived filters", async () => {
    const user = userEvent.setup();
    useProjects.mockReturnValue(result({ projects: [] }));

    renderWithIntl(<ProjectsView />);

    expect(screen.getByText("Belum ada proyek")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Arsip" }));

    expect(useProjects).toHaveBeenLastCalledWith(true);
    expect(screen.getByText("Tidak ada proyek di arsip")).toBeInTheDocument();
  });

  it("toggles favorites through the mutation", async () => {
    const user = userEvent.setup();
    const mutations = workspaceMutations();
    mutations.favoriteProject.mutateAsync = vi.fn(async () => project);
    useWorkspaceMutations.mockReturnValue(mutations);
    useProjects.mockReturnValue(result({ projects: [project] }));

    renderWithIntl(<ProjectsView />);

    await user.click(screen.getByRole("button", { name: "Favoritkan Website" }));

    await waitFor(() => {
      expect(mutations.favoriteProject.mutateAsync).toHaveBeenCalledWith({
        projectId: "project-1",
        favorite: true,
      });
    });
    expect(toastSuccess).toHaveBeenCalledWith("Proyek ditambahkan ke favorit.");
  });

  it("shows a retryable error and sign-in state", async () => {
    const refetch = vi.fn();
    useProjects.mockReturnValue(
      result({
        projects: [],
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Server Error",
          status: 500,
          detail: "Boom",
          instance: "/api/v1/projects",
          requestId: "test",
        }),
        refetch,
      }),
    );

    renderWithIntl(<ProjectsView />);

    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat proyek");
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(refetch).toHaveBeenCalled();

    useProjects.mockReturnValue(
      result({
        projects: [],
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Unauthorized",
          status: 401,
          detail: "Sign in.",
          instance: "/api/v1/auth/me",
          requestId: "test",
          code: "UNAUTHENTICATED",
        }),
      }),
    );

    renderWithIntl(<ProjectsView />);

    expect(screen.getByText("Masuk untuk melihat proyek")).toBeInTheDocument();
  });
});

describe("ProjectBoardsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceMutations.mockReturnValue(workspaceMutations());
    useProject.mockReturnValue(result({ project }));
  });

  it("renders boards with breadcrumbs and navigation", () => {
    useProjectBoards.mockReturnValue(result({ project, boards: [board] }));

    renderWithIntl(<ProjectBoardsView projectId={project.id} />);

    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Website", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buka board Roadmap" })).toHaveAttribute(
      "href",
      "/boards/board-1",
    );
    expect(screen.getByText("Quarterly plan")).toBeInTheDocument();
  });

  it("filters archived boards", async () => {
    const user = userEvent.setup();
    useProjectBoards.mockReturnValue(result({ project, boards: [] }));

    renderWithIntl(<ProjectBoardsView projectId={project.id} />);

    expect(screen.getByText("Belum ada board")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Arsip" }));

    expect(useProjectBoards).toHaveBeenLastCalledWith(project.id, true);
    expect(screen.getByText("Tidak ada board di arsip")).toBeInTheDocument();
  });

  it("shows a not-found state for foreign projects", () => {
    useProjectBoards.mockReturnValue(
      result({
        project: undefined,
        boards: [],
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Not Found",
          status: 404,
          detail: "Missing",
          instance: "/api/v1/projects/project-1",
          requestId: "test",
        }),
      }),
    );

    renderWithIntl(<ProjectBoardsView projectId={project.id} />);

    expect(screen.getByText("Proyek tidak ditemukan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kembali ke proyek" })).toHaveAttribute(
      "href",
      "/projects",
    );
  });
});

describe("BoardView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceMutations.mockReturnValue(workspaceMutations());
    useBoardMutations.mockReturnValue(boardMutations());
    useProject.mockReturnValue(result({ project }));
    useProjectAccess.mockReturnValue(
      result({
        members: [
          {
            userId: "user-member",
            email: "member@acme.test",
            name: "Member",
            organizationRole: "member",
            overrideRole: null,
            effectiveRole: "member",
            source: "organization",
          },
        ],
      }),
    );
    useBoardSnapshot.mockReturnValue(result({ snapshot: emptySnapshot() }));
  });

  it("renders the board header and empty canvas", () => {
    useBoard.mockReturnValue(result({ board }));

    renderWithIntl(<BoardView boardId={board.id} />);

    expect(screen.getByRole("heading", { name: "Roadmap", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Board masih kosong")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Website" })).toHaveAttribute(
      "href",
      "/projects/project-1",
    );
  });

  it("offers a first-list action to editors but not viewers", () => {
    useBoard.mockReturnValue(result({ board }));

    const { unmount } = renderWithIntl(<BoardView boardId={board.id} />);

    expect(screen.getByRole("button", { name: "Tambah list" })).toBeInTheDocument();
    unmount();

    useProjectAccess.mockReturnValue(
      result({
        members: [
          {
            userId: "user-member",
            email: "member@acme.test",
            name: "Member",
            organizationRole: "viewer",
            overrideRole: null,
            effectiveRole: "viewer",
            source: "organization",
          },
        ],
      }),
    );

    renderWithIntl(<BoardView boardId={board.id} />);

    expect(screen.queryByRole("button", { name: "Tambah list" })).not.toBeInTheDocument();
  });

  it("shows a retryable snapshot error without losing the board context", async () => {
    const refetchSnapshot = vi.fn();
    useBoard.mockReturnValue(result({ board }));
    useBoardSnapshot.mockReturnValue(
      result({
        snapshot: undefined,
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Server Error",
          status: 500,
          detail: "Boom",
          instance: "/api/v1/boards/board-1/snapshot",
          requestId: "test",
        }),
        refetch: refetchSnapshot,
      }),
    );

    renderWithIntl(<BoardView boardId={board.id} />);

    expect(screen.getByRole("heading", { name: "Roadmap", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat list dan card");
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(refetchSnapshot).toHaveBeenCalled();
  });

  it("shows a retryable error state", async () => {
    const refetch = vi.fn();
    useBoard.mockReturnValue(
      result({
        board: undefined,
        isError: true,
        error: new ApiError({
          type: "about:blank",
          title: "Server Error",
          status: 500,
          detail: "Boom",
          instance: "/api/v1/boards/board-1",
          requestId: "test",
        }),
        refetch,
      }),
    );

    renderWithIntl(<BoardView boardId={board.id} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat board");
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(refetch).toHaveBeenCalled();
  });
});
