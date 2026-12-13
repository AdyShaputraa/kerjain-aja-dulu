import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SharedViewFilterBar } from "@/components/workspace/views/shared-filter-bar";

import { renderWithIntl } from "./test-utils";

import type {
  ProjectAccessMember,
  WorkspaceCustomField,
  WorkspaceLabel,
} from "@/lib/api/workspace";
import type { ViewFilters } from "@/lib/views/filters";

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

const customField: WorkspaceCustomField = {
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

function filters(overrides: Partial<ViewFilters> = {}): ViewFilters {
  return { assignee: [], label: [], custom: {}, ...overrides };
}

describe("SharedViewFilterBar", () => {
  it("changes shared assignee, label, and due filters", async () => {
    const onChange = vi.fn();

    renderWithIntl(
      <SharedViewFilterBar
        filters={filters()}
        members={[member]}
        labels={[label]}
        customFields={[customField]}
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

  it("filters by a custom field and removes active chips", async () => {
    const onChange = vi.fn();

    renderWithIntl(
      <SharedViewFilterBar
        filters={filters({ assignee: [member.userId], custom: { priority: "High" } })}
        members={[member]}
        labels={[label]}
        customFields={[customField]}
        isFiltering
        onChange={onChange}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByText("Penerima: Andi")).toBeInTheDocument();
    expect(screen.getByText("Prioritas: High")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Memfilter/);

    await userEvent.selectOptions(screen.getByLabelText("Prioritas"), "Low");
    expect(onChange).toHaveBeenLastCalledWith(
      filters({ assignee: [member.userId], custom: { priority: "Low" } }),
    );

    await userEvent.click(screen.getByRole("button", { name: "Hapus filter Prioritas: High" }));
    expect(onChange).toHaveBeenLastCalledWith(filters({ assignee: [member.userId] }));
  });

  it("clears every filter", async () => {
    const onClear = vi.fn();

    renderWithIntl(
      <SharedViewFilterBar
        filters={filters({ due: "none" })}
        members={[]}
        labels={[]}
        customFields={[]}
        isFiltering={false}
        onChange={vi.fn()}
        onClear={onClear}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Hapus filter" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
