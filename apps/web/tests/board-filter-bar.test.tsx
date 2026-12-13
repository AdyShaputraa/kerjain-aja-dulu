import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { BoardFilterBar } from "@/components/workspace/board/board-filter-bar";

import { renderWithIntl } from "./test-utils";

import type { BoardSnapshotFilters } from "@/lib/board/filters";
import type {
  ProjectAccessMember,
  WorkspaceCustomField,
  WorkspaceLabel,
} from "@/lib/api/workspace";

const member: ProjectAccessMember = {
  userId: "user-1",
  email: "andi@example.com",
  name: "Andi",
  organizationRole: "member",
  overrideRole: null,
  effectiveRole: "member",
  source: "organization",
};

const label: WorkspaceLabel = {
  id: "label-1",
  boardId: "board-1",
  name: "Bug",
  color: "red",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function filters(overrides: Partial<BoardSnapshotFilters> = {}): BoardSnapshotFilters {
  return { assignee: [], label: [], custom: {}, ...overrides };
}

describe("BoardFilterBar", () => {
  it("changes assignee, label, and due filters", async () => {
    const onChange = vi.fn();

    renderWithIntl(
      <BoardFilterBar
        filters={filters()}
        members={[member]}
        labels={[label]}
        isFiltering={false}
        onChange={onChange}
        onClear={vi.fn()}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Penerima tugas"), member.userId);
    expect(onChange).toHaveBeenLastCalledWith(filters({ assignee: [member.userId] }));

    await userEvent.selectOptions(screen.getByLabelText("Label"), label.id);
    expect(onChange).toHaveBeenLastCalledWith(filters({ label: [label.id] }));

    await userEvent.selectOptions(screen.getByLabelText("Tenggat"), "week");
    expect(onChange).toHaveBeenLastCalledWith(filters({ due: "week" }));
  });

  it("shows active chips and removes them individually", async () => {
    const onChange = vi.fn();

    renderWithIntl(
      <BoardFilterBar
        filters={filters({ assignee: [member.userId], label: [label.id], due: "today" })}
        members={[member]}
        labels={[label]}
        isFiltering
        onChange={onChange}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByText("Penerima: Andi")).toBeInTheDocument();
    expect(screen.getByText("Label: Bug")).toBeInTheDocument();
    expect(screen.getByText("Tenggat: Hari ini")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Memfilter/);

    await userEvent.click(screen.getByRole("button", { name: "Hapus filter Andi" }));
    expect(onChange).toHaveBeenLastCalledWith(filters({ label: [label.id], due: "today" }));
  });

  it("clears every filter and exposes labelled controls", async () => {
    const onClear = vi.fn();

    renderWithIntl(
      <BoardFilterBar
        filters={filters({ due: "none" })}
        members={[]}
        labels={[]}
        isFiltering={false}
        onChange={vi.fn()}
        onClear={onClear}
      />,
    );

    const region = screen.getByRole("region", { name: "Filter board" });

    expect(within(region).getByLabelText("Penerima tugas")).toBeInTheDocument();
    expect(within(region).getByLabelText("Tenggat")).toHaveValue("none");

    await userEvent.click(within(region).getByRole("button", { name: "Hapus filter" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("filters by a custom field and shows a removable chip", async () => {
    const onChange = vi.fn();
    const field: WorkspaceCustomField = {
      id: "field-1",
      projectId: "project-1",
      name: "Prioritas",
      key: "priority",
      type: "select",
      options: ["Low", "High"],
      required: false,
      position: "a0",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    renderWithIntl(
      <BoardFilterBar
        filters={filters({ custom: { priority: "High" } })}
        members={[]}
        labels={[]}
        customFields={[field]}
        isFiltering={false}
        onChange={onChange}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByText("Prioritas: High")).toBeInTheDocument();
    expect(screen.getByLabelText("Prioritas")).toHaveValue("High");

    await userEvent.selectOptions(screen.getByLabelText("Prioritas"), "Low");
    expect(onChange).toHaveBeenLastCalledWith(filters({ custom: { priority: "Low" } }));

    await userEvent.click(screen.getByRole("button", { name: "Hapus filter Prioritas: High" }));
    expect(onChange).toHaveBeenLastCalledWith(filters());
  });
});
