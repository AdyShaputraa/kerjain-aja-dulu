import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CustomFieldsView } from "@/components/workspace/custom-fields/custom-fields-view";

import { renderWithIntl } from "./test-utils";

import type { ReactNode } from "react";

const state = vi.hoisted(() => ({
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
    isLoading: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  access: {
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
    membership: { organizationId: "org-1", role: "admin" },
    session: { user: { id: "user-1" } },
    isLoading: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  fields: {
    customFields: [] as unknown[],
    isLoading: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  mutations: {
    createCustomField: {
      mutateAsync: vi.fn(async () => ({})),
      isPending: false,
      variables: undefined,
    },
    updateCustomField: {
      mutateAsync: vi.fn(async () => ({})),
      isPending: false,
      variables: undefined,
    },
    deleteCustomField: {
      mutateAsync: vi.fn(async () => undefined),
      isPending: false,
      variables: undefined,
    },
  },
}));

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

vi.mock("@/lib/workspace/use-workspace", () => ({
  useProject: () => state.project,
  useProjectAccess: () => state.access,
}));

vi.mock("@/lib/custom-fields/use-custom-fields", () => ({
  useProjectCustomFields: () => state.fields,
  useCustomFieldMutations: () => state.mutations,
}));

describe("CustomFieldsView", () => {
  beforeEach(() => {
    state.project.isLoading = false;
    state.project.isError = false;
    state.project.error = null;
    state.access.isLoading = false;
    state.access.isError = false;
    state.access.error = null;
    state.access.members[0]!.effectiveRole = "admin";
    state.access.membership.role = "admin";
    state.fields.customFields = [];
    state.fields.isLoading = false;
    state.fields.isError = false;
    state.fields.error = null;
    vi.clearAllMocks();
  });

  it("shows a loading state while definitions load", () => {
    state.fields.isLoading = true;

    renderWithIntl(<CustomFieldsView projectId="project-1" />);

    expect(screen.getByText("Memuat custom field")).toBeInTheDocument();
  });

  it("shows a retryable error state", async () => {
    state.project.isError = true;
    state.project.error = new Error("boom");

    renderWithIntl(<CustomFieldsView projectId="project-1" />);

    expect(screen.getByText("Gagal memuat custom field")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(state.project.refetch).toHaveBeenCalled();
  });

  it("shows an empty state and opens the create dialog for admins", async () => {
    renderWithIntl(<CustomFieldsView projectId="project-1" />);

    expect(screen.getByText("Belum ada custom field")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Buat field pertama" }));
    expect(screen.getByRole("dialog", { name: "Custom field baru" })).toBeInTheDocument();
  });

  it("hides management actions from members", () => {
    state.access.members[0]!.effectiveRole = "member";
    state.access.membership.role = "member";

    renderWithIntl(<CustomFieldsView projectId="project-1" />);

    expect(
      screen.getByText(
        "Anda dapat melihat field, tetapi hanya Owner dan Admin project yang dapat mengubahnya.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Field baru" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buat field pertama" })).not.toBeInTheDocument();
  });
});
