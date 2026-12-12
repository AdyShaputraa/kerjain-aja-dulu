import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AnchorHTMLAttributes, ReactNode } from "react";

const { useProject, useProjectAccess, useBoard, useWorkspaceMutations, toastSuccess, routerPush } =
  vi.hoisted(() => ({
    useProject: vi.fn(),
    useProjectAccess: vi.fn(),
    useBoard: vi.fn(),
    useWorkspaceMutations: vi.fn(),
    toastSuccess: vi.fn(),
    routerPush: vi.fn(),
  }));

vi.mock("@/lib/workspace/use-workspace", () => ({
  useProject,
  useProjectAccess,
  useBoard,
  useWorkspaceMutations,
  BOARD_BACKGROUND_CLASSES: {
    ocean: "bg-ocean",
    sunset: "bg-sunset",
    forest: "bg-forest",
    plum: "bg-plum",
    slate: "bg-slate",
    sand: "bg-sand",
  },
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
  useRouter: () => ({ replace: vi.fn(), push: routerPush }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));

import { BoardSettingsView } from "@/components/workspace/board-settings-view";
import { ProjectSettingsView } from "@/components/workspace/project-settings-view";

import { renderWithIntl } from "./test-utils";

import type { ProjectAccessMember, WorkspaceBoard, WorkspaceProject } from "@/lib/api/workspace";

const project: WorkspaceProject = {
  id: "project-1",
  name: "Website",
  key: "WEB",
  description: "Public site",
  archivedAt: null,
  isFavorite: false,
  createdById: "user-owner",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const board: WorkspaceBoard = {
  id: "board-1",
  projectId: project.id,
  name: "Roadmap",
  description: "Quarterly plan",
  backgroundPreset: "ocean",
  archivedAt: null,
  isFavorite: false,
  createdById: "user-owner",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const session = {
  user: { id: "user-owner", email: "owner@example.com", name: "Owner" },
  memberships: [],
};

function membership(role: "owner" | "member" | "viewer") {
  return {
    id: `membership-${role}`,
    organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    status: "active" as const,
  };
}

function accessMember(
  overrides: Partial<ProjectAccessMember> & Pick<ProjectAccessMember, "userId" | "email">,
): ProjectAccessMember {
  return {
    name: null,
    organizationRole: "member",
    overrideRole: null,
    effectiveRole: "member",
    source: "organization",
    ...overrides,
  };
}

const members: ProjectAccessMember[] = [
  accessMember({
    userId: "user-owner",
    email: "owner@example.com",
    name: "Owner",
    organizationRole: "owner",
    effectiveRole: "owner",
    source: "admin_bypass",
  }),
  accessMember({
    userId: "user-member",
    email: "member@example.com",
    name: "Member",
    organizationRole: "member",
    effectiveRole: "member",
  }),
  accessMember({
    userId: "user-viewer",
    email: "viewer@example.com",
    name: "Viewer",
    organizationRole: "viewer",
    effectiveRole: "viewer",
  }),
];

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
    setProjectAccess: mutation(),
    removeProjectAccess: mutation(),
  };
}

function projectAccess(role: "owner" | "member" | "viewer" = "owner") {
  const actor =
    role === "viewer"
      ? { id: "user-viewer", email: "viewer@example.com" }
      : role === "member"
        ? { id: "user-member", email: "member@example.com" }
        : { id: "user-owner", email: "owner@example.com" };

  return {
    session: { ...session, user: { ...session.user, ...actor } },
    membership: membership(role),
    members,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  };
}

function projectResult(overrides: Record<string, unknown> = {}) {
  return {
    session,
    membership: membership("owner"),
    project,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

function boardResult(overrides: Record<string, unknown> = {}) {
  return {
    session,
    membership: membership("owner"),
    board,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe("ProjectSettingsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceMutations.mockReturnValue(workspaceMutations());
    useProject.mockReturnValue(projectResult());
    useProjectAccess.mockReturnValue(projectAccess());
  });

  it("announces loading with a status role", () => {
    useProject.mockReturnValue(projectResult({ isLoading: true, project: undefined }));

    renderWithIntl(<ProjectSettingsView projectId={project.id} />);

    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  });

  it("keeps viewers read-only", async () => {
    useProjectAccess.mockReturnValue(projectAccess("viewer"));

    renderWithIntl(<ProjectSettingsView projectId={project.id} />);

    expect(await screen.findByDisplayValue("Website")).toBeDisabled();
    expect(screen.getByText("Kamu hanya punya akses baca ke pengaturan ini.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan perubahan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("saves project fields and updates an access override", async () => {
    const user = userEvent.setup();
    const mutations = workspaceMutations();
    mutations.updateProject.mutateAsync = vi.fn(async () => project);
    mutations.setProjectAccess.mutateAsync = vi.fn(async () => members[1]);
    useWorkspaceMutations.mockReturnValue(mutations);

    renderWithIntl(<ProjectSettingsView projectId={project.id} />);

    const name = await screen.findByDisplayValue("Website");

    await user.clear(name);
    await user.type(name, "Website Baru");
    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    await waitFor(() => {
      expect(mutations.updateProject.mutateAsync).toHaveBeenCalledWith({
        projectId: project.id,
        values: { name: "Website Baru", key: "WEB", description: "Public site" },
      });
    });

    await user.selectOptions(screen.getByLabelText("Override role untuk Member"), "viewer");

    await waitFor(() => {
      expect(mutations.setProjectAccess.mutateAsync).toHaveBeenCalledWith({
        projectId: project.id,
        userId: "user-member",
        role: "viewer",
      });
    });
    expect(toastSuccess).toHaveBeenCalledWith("Override akses Member disimpan.");
  });

  it("archives after confirmation and returns to the project list", async () => {
    const user = userEvent.setup();
    const mutations = workspaceMutations();
    mutations.archiveProject.mutateAsync = vi.fn(async () => project);
    useWorkspaceMutations.mockReturnValue(mutations);

    renderWithIntl(<ProjectSettingsView projectId={project.id} />);

    await user.click(await screen.findByRole("button", { name: "Arsipkan" }));

    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveTextContent("Website akan hilang dari daftar aktif");

    await user.click(within(dialog).getByRole("button", { name: "Arsipkan" }));

    await waitFor(() => {
      expect(mutations.archiveProject.mutateAsync).toHaveBeenCalledWith({
        projectId: project.id,
        archived: true,
      });
    });
    expect(routerPush).toHaveBeenCalledWith("/projects");
  });
});

describe("BoardSettingsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWorkspaceMutations.mockReturnValue(workspaceMutations());
    useBoard.mockReturnValue(boardResult());
    useProject.mockReturnValue(projectResult());
    useProjectAccess.mockReturnValue(projectAccess());
  });

  it("saves board fields and the selected background", async () => {
    const user = userEvent.setup();
    const mutations = workspaceMutations();
    mutations.updateBoard.mutateAsync = vi.fn(async () => board);
    useWorkspaceMutations.mockReturnValue(mutations);

    renderWithIntl(<BoardSettingsView boardId={board.id} />);

    expect(await screen.findByDisplayValue("Roadmap")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Sunset" }));
    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    await waitFor(() => {
      expect(mutations.updateBoard.mutateAsync).toHaveBeenCalledWith({
        boardId: board.id,
        values: {
          name: "Roadmap",
          description: "Quarterly plan",
          backgroundPreset: "sunset",
        },
      });
    });
    expect(toastSuccess).toHaveBeenCalledWith("Pengaturan board disimpan.");
  });

  it("keeps viewers read-only", async () => {
    useProjectAccess.mockReturnValue(projectAccess("viewer"));

    renderWithIntl(<BoardSettingsView boardId={board.id} />);

    expect(await screen.findByDisplayValue("Roadmap")).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Ocean" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Simpan perubahan" })).not.toBeInTheDocument();
  });

  it("archives after confirmation and returns to the project", async () => {
    const user = userEvent.setup();
    const mutations = workspaceMutations();
    mutations.archiveBoard.mutateAsync = vi.fn(async () => board);
    useWorkspaceMutations.mockReturnValue(mutations);

    renderWithIntl(<BoardSettingsView boardId={board.id} />);

    await user.click(await screen.findByRole("button", { name: "Arsipkan" }));

    const dialog = screen.getByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: "Arsipkan" }));

    await waitFor(() => {
      expect(mutations.archiveBoard.mutateAsync).toHaveBeenCalledWith({
        boardId: board.id,
        archived: true,
      });
    });
    expect(routerPush).toHaveBeenCalledWith(`/projects/${project.id}`);
  });
});
