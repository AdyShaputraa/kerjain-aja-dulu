import { describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

import { isReportableError } from "@/components/query-provider";
import { ApiError } from "@/lib/api/client";

function apiError(status: number) {
  return new ApiError({
    type: "about:blank",
    title: "Error",
    status,
    detail: "Something failed.",
    instance: "/api/v1/test",
    requestId: "req-1",
  });
}

describe("isReportableError", () => {
  it("does not report client errors", () => {
    expect(isReportableError(apiError(400))).toBe(false);
    expect(isReportableError(apiError(404))).toBe(false);
    expect(isReportableError(apiError(422))).toBe(false);
  });

  it("reports server, network, and unknown errors", () => {
    expect(isReportableError(apiError(0))).toBe(true);
    expect(isReportableError(apiError(500))).toBe(true);
    expect(isReportableError(new Error("boom"))).toBe(true);
    expect(isReportableError("boom")).toBe(true);
  });
});
