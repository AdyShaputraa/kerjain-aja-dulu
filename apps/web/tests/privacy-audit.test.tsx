import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DeleteAccountDialog } from "@/components/settings/delete-account-dialog";
import { AuditLogTable } from "@/components/settings/audit-log-table";

import type { AuditLog } from "@/lib/api/audit";

import { renderWithIntl } from "./test-utils";

const { requestDeletion, onOpenChange, onSelect } = vi.hoisted(() => ({
  requestDeletion: vi.fn(),
  onOpenChange: vi.fn(),
  onSelect: vi.fn(),
}));

vi.mock("@/lib/privacy/use-privacy", () => ({
  useAccountDeletion: () => ({
    request: { mutateAsync: requestDeletion, isPending: false },
  }),
}));

const log: AuditLog = {
  id: "log-1",
  actorId: "user-1",
  actorName: "Owner",
  action: "membership.role_changed",
  entityType: "membership",
  entityId: "membership-1",
  metadata: { role: "admin" },
  ip: "127.0.0.1",
  userAgent: "vitest",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("privacy and audit UI", () => {
  beforeEach(() => {
    requestDeletion.mockReset();
    onOpenChange.mockReset();
    onSelect.mockReset();
  });

  it("requires the typed confirmation word and a credential before deleting", async () => {
    const user = userEvent.setup();

    renderWithIntl(<DeleteAccountDialog open onOpenChange={onOpenChange} />);

    await user.click(screen.getByRole("button", { name: "Minta penghapusan" }));
    expect(await screen.findByText("Ketik kata konfirmasi dengan tepat.")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Ketik HAPUS untuk konfirmasi/), "HAPUS");
    await user.click(screen.getByRole("button", { name: "Minta penghapusan" }));
    expect(
      await screen.findByText("Masukkan password atau kode 2FA yang valid."),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("Password"), "correct horse battery staple");
    requestDeletion.mockResolvedValue({
      id: "deletion-1",
      status: "pending",
      requestedAt: "2026-01-01T00:00:00.000Z",
      scheduledFor: "2026-01-31T00:00:00.000Z",
      reason: null,
    });
    await user.click(screen.getByRole("button", { name: "Minta penghapusan" }));

    await waitFor(() => {
      expect(requestDeletion).toHaveBeenCalledWith({
        password: "correct horse battery staple",
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it("renders audit rows and opens a detail view", async () => {
    const user = userEvent.setup();

    renderWithIntl(<AuditLogTable logs={[log]} onSelect={onSelect} />);

    expect(screen.getByText("membership.role_changed")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Lihat detail membership.role_changed" }));
    expect(onSelect).toHaveBeenCalledWith(log);
  });
});
