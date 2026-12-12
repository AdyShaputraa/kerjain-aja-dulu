import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ActivityTimeline } from "@/components/workspace/card-details/activity-timeline";

import { renderWithIntl } from "./test-utils";

vi.mock("@/lib/workspace/use-workspace", () => ({
  useWorkspaceSession: () => ({
    data: { membership: { organizationId: "org-1" } },
  }),
}));

vi.mock("@/lib/board/use-collaboration", () => ({
  useCardActivities: () => ({
    activities: [
      {
        id: "activity-1",
        verb: "card.created",
        entityType: "card",
        entityId: "card-1",
        cardId: "card-1",
        actor: { id: "user-1", name: "Andi", email: "andi@example.com" },
        metadata: {},
        createdAt: "2026-12-12T10:00:00.000Z",
      },
      {
        id: "activity-2",
        verb: "attachment.uploaded",
        entityType: "attachment",
        entityId: "attachment-1",
        cardId: "card-1",
        actor: { id: "user-1", name: "Andi", email: "andi@example.com" },
        metadata: { fileName: "report.pdf" },
        createdAt: "2026-12-12T11:00:00.000Z",
      },
    ],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    hasNextPage: true,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }),
}));

describe("ActivityTimeline", () => {
  it("renders translated card activity and attachment names", () => {
    renderWithIntl(<ActivityTimeline cardId="card-1" />);

    expect(screen.getByText("membuat card ini")).toBeInTheDocument();
    expect(screen.getByText("mengunggah lampiran")).toBeInTheDocument();
    expect(screen.getByText(/report.pdf/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Muat lebih banyak" })).toBeInTheDocument();
  });
});
