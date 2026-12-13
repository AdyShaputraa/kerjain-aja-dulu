import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AutomationRuleList } from "@/components/workspace/automation/automation-rule-list";
import { RuleBuilderDialog } from "@/components/workspace/automation/rule-builder-dialog";

import type { AutomationRule } from "@/lib/api/automation";

import { renderWithIntl } from "./test-utils";

const rule: AutomationRule = {
  id: "rule-1",
  projectId: "project-1",
  name: "Assign reviewer",
  triggerType: "card.moved",
  triggerConfig: { toListId: "list-done" },
  actions: [{ type: "set_assignee", userId: "user-1" }],
  enabled: true,
  createdById: "user-1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("automation components", () => {
  it("lists rules with management actions for admins", () => {
    renderWithIntl(
      <AutomationRuleList
        rules={[rule]}
        canManage
        pendingRuleId={null}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onToggle={vi.fn()}
        onShowRuns={vi.fn()}
      />,
    );

    expect(screen.getByText("Assign reviewer")).toBeInTheDocument();
    expect(screen.getByText("Aktif")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Nonaktifkan/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ubah/ })).toBeInTheDocument();
  });

  it("hides management actions for read-only users", () => {
    renderWithIntl(
      <AutomationRuleList
        rules={[rule]}
        canManage={false}
        pendingRuleId={null}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onToggle={vi.fn()}
        onShowRuns={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Lihat eksekusi Assign reviewer" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ubah/ })).not.toBeInTheDocument();
  });

  it("validates required fields in the builder", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithIntl(
      <RuleBuilderDialog
        open
        onOpenChange={vi.fn()}
        options={{
          lists: [{ id: "list-done", name: "Done" }],
          labels: [],
          members: [{ userId: "user-1", name: "Ani", email: "ani@example.com" }],
        }}
        initialRule={null}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Simpan aturan" }));

    expect(await screen.findByText("Masukkan nama aturan.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits a valid rule", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => undefined);

    renderWithIntl(
      <RuleBuilderDialog
        open
        onOpenChange={vi.fn()}
        options={{
          lists: [{ id: "list-done", name: "Done" }],
          labels: [],
          members: [{ userId: "user-1", name: "Ani", email: "ani@example.com" }],
        }}
        initialRule={null}
        onSubmit={onSubmit}
      />,
    );

    await user.type(screen.getByLabelText("Nama aturan"), "Assign reviewer");
    await user.selectOptions(screen.getByLabelText("Ke list"), "list-done");
    await user.selectOptions(screen.getByLabelText("Anggota"), "user-1");
    await user.click(screen.getByRole("button", { name: "Simpan aturan" }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Assign reviewer",
      triggerConfig: { toListId: "list-done" },
      actions: [{ type: "set_assignee", userId: "user-1" }],
      enabled: true,
    });
  });
});
