import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CustomFieldDialog } from "@/components/workspace/custom-fields/custom-field-dialog";
import { CustomFieldList } from "@/components/workspace/custom-fields/custom-field-list";
import { CustomFieldSection } from "@/components/workspace/card-details/custom-field-section";

import { renderWithIntl } from "./test-utils";

import type { CardDetailMutations } from "@/lib/board/use-card-details";
import type { CardCustomField, WorkspaceCustomField } from "@/lib/api/workspace";
import type { ReactNode } from "react";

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

function workspaceField(overrides: Partial<WorkspaceCustomField> = {}): WorkspaceCustomField {
  return {
    id: "field-1",
    projectId: "project-1",
    name: "Priority",
    key: "priority",
    type: "select",
    options: ["Low", "High"],
    required: false,
    position: "a0",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function cardField(overrides: Partial<CardCustomField> = {}): CardCustomField {
  return {
    id: "field-1",
    key: "priority",
    name: "Priority",
    type: "select",
    options: ["Low", "High"],
    required: false,
    value: null,
    ...overrides,
  };
}

function mutations(): CardDetailMutations {
  return {
    setCustomFieldValue: {
      mutateAsync: vi.fn(async () => ({})),
      isPending: false,
      variables: undefined,
    },
    clearCustomFieldValue: {
      mutateAsync: vi.fn(async () => undefined),
      isPending: false,
      variables: undefined,
    },
  } as unknown as CardDetailMutations;
}

describe("CustomFieldDialog", () => {
  it("derives the key from the name and submits select options", async () => {
    const onSubmit = vi.fn(async () => undefined);

    renderWithIntl(
      <CustomFieldDialog
        open
        field={null}
        pending={false}
        error={null}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await userEvent.type(screen.getByLabelText("Nama field"), "Story Points");
    expect(screen.getByLabelText("Key")).toHaveValue("story_points");

    await userEvent.selectOptions(screen.getByLabelText("Tipe"), "select");
    await userEvent.click(screen.getByRole("button", { name: "Tambah opsi" }));
    await userEvent.type(screen.getByLabelText("Opsi 1"), "High");
    await userEvent.click(screen.getByLabelText("Wajib diisi"));
    await userEvent.click(screen.getByRole("button", { name: "Buat field" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        name: "Story Points",
        key: "story_points",
        type: "select",
        options: ["High"],
        required: true,
      });
    });
  });

  it("shows inline validation without calling the API", async () => {
    const onSubmit = vi.fn(async () => undefined);

    renderWithIntl(
      <CustomFieldDialog
        open
        field={null}
        pending={false}
        error={null}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Buat field" }));
    expect(screen.getByText("Nama field wajib diisi.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Nama field"), "Priority");
    await userEvent.selectOptions(screen.getByLabelText("Tipe"), "select");
    await userEvent.click(screen.getByRole("button", { name: "Buat field" }));

    expect(screen.getByText("Field pilihan membutuhkan minimal satu opsi.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("locks the type while editing an existing field", () => {
    renderWithIntl(
      <CustomFieldDialog
        open
        field={workspaceField()}
        pending={false}
        error={null}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn(async () => undefined)}
      />,
    );

    expect(screen.getByLabelText("Nama field")).toHaveValue("Priority");
    expect(screen.getByLabelText("Tipe")).toBeDisabled();
    expect(screen.getByText("Tipe field tidak dapat diubah setelah dibuat.")).toBeInTheDocument();
  });
});

describe("CustomFieldList", () => {
  it("renders definitions and exposes management actions", async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    renderWithIntl(
      <CustomFieldList
        fields={[
          workspaceField(),
          workspaceField({
            id: "field-2",
            name: "Estimate",
            key: "estimate",
            type: "number",
            options: [],
            required: true,
          }),
        ]}
        canManage
        pendingDeleteId={null}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText("Priority")).toBeInTheDocument();
    expect(screen.getByText("priority")).toBeInTheDocument();
    expect(screen.getByText("Pilihan")).toBeInTheDocument();
    expect(screen.getByText("Wajib")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Ubah Priority" }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "field-1" }));

    await userEvent.click(screen.getByRole("button", { name: "Hapus Priority" }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "field-1" }));
  });

  it("hides management actions for read-only members", () => {
    renderWithIntl(
      <CustomFieldList
        fields={[workspaceField()]}
        canManage={false}
        pendingDeleteId={null}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Ubah Priority" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hapus Priority" })).not.toBeInTheDocument();
  });
});

describe("CustomFieldSection", () => {
  it("renders read-only values for viewers", () => {
    renderWithIntl(
      <CustomFieldSection
        fields={[
          cardField({ type: "text", name: "Notes", value: "Urgent migration" }),
          cardField({
            id: "field-2",
            name: "Launch",
            type: "date",
            options: [],
            value: "2026-12-31",
          }),
        ]}
        readOnly
        mutations={mutations()}
      />,
    );

    expect(screen.getByText("Urgent migration")).toBeInTheDocument();
    expect(screen.getByText(/31 Des 2026|Dec 31, 2026/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Notes")).not.toBeInTheDocument();
  });

  it("saves a text value on blur", async () => {
    const fake = mutations();

    renderWithIntl(
      <CustomFieldSection
        fields={[cardField({ type: "text", name: "Notes", options: [], value: "Old" })]}
        readOnly={false}
        mutations={fake}
      />,
    );

    const input = screen.getByLabelText("Notes");

    fireEvent.change(input, { target: { value: "Updated" } });
    fireEvent.blur(input);

    await waitFor(() => {
      expect(fake.setCustomFieldValue.mutateAsync).toHaveBeenCalledWith({
        fieldId: "field-1",
        value: "Updated",
      });
    });
  });

  it("saves a select value on change", async () => {
    const fake = mutations();

    renderWithIntl(
      <CustomFieldSection
        fields={[cardField({ value: "Low" })]}
        readOnly={false}
        mutations={fake}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Priority"), "High");

    expect(fake.setCustomFieldValue.mutateAsync).toHaveBeenCalledWith({
      fieldId: "field-1",
      value: "High",
    });
  });

  it("blocks clearing a required field", async () => {
    const fake = mutations();

    renderWithIntl(
      <CustomFieldSection
        fields={[
          cardField({ type: "text", name: "Notes", options: [], value: "Keep me", required: true }),
        ]}
        readOnly={false}
        mutations={fake}
      />,
    );

    const input = screen.getByLabelText(/Notes/);

    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.blur(input);

    expect(await screen.findByText("Field ini wajib diisi.")).toBeInTheDocument();
    expect(fake.clearCustomFieldValue.mutateAsync).not.toHaveBeenCalled();
  });

  it("clears an optional value", async () => {
    const fake = mutations();

    renderWithIntl(
      <CustomFieldSection
        fields={[cardField({ type: "text", name: "Notes", options: [], value: "Remove me" })]}
        readOnly={false}
        mutations={fake}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Hapus nilai" }));

    await waitFor(() => {
      expect(fake.clearCustomFieldValue.mutateAsync).toHaveBeenCalledWith("field-1");
    });
  });
});
