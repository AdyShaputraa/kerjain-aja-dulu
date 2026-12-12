import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiStatus } from "@/components/api-status";

import { renderWithIntl } from "./test-utils";

const fetchMock = vi.fn();

function renderApiStatus() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return renderWithIntl(
    <QueryClientProvider client={queryClient}>
      <ApiStatus />
    </QueryClientProvider>,
  );
}

function pingResponse() {
  return new Response(
    JSON.stringify({
      status: "ok",
      service: "api",
      timestamp: "2026-12-12T08:30:00.000Z",
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );
}

describe("ApiStatus", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows a loading state while the request is pending", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));

    renderApiStatus();

    expect(screen.getByRole("status")).toHaveTextContent("Memeriksa koneksi API");
    expect(screen.getByRole("region", { name: "Status API" })).toHaveAttribute("aria-busy", "true");
  });

  it("shows the connected state after a successful request", async () => {
    fetchMock.mockResolvedValue(pingResponse());

    renderApiStatus();

    expect(await screen.findByText("API terhubung")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Periksa ulang" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("shows an error with a request id and retries", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValue(pingResponse());

    const user = userEvent.setup();

    renderApiStatus();

    const alert = await screen.findByRole("alert");

    expect(alert).toHaveTextContent("API tidak dapat dihubungi");
    expect(alert).toHaveTextContent("ID permintaan:");
    expect(alert).toHaveTextContent("Coba lagi");

    await user.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(await screen.findByText("API terhubung")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renders the error state in English", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    renderWithIntl(
      <QueryClientProvider client={queryClient}>
        <ApiStatus />
      </QueryClientProvider>,
      { locale: "en" },
    );

    expect(await screen.findByText("The API is unreachable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("does not exceed the expected request count after a retry", async () => {
    fetchMock.mockResolvedValue(pingResponse());

    const user = userEvent.setup();

    renderApiStatus();

    await screen.findByText("API terhubung");
    await user.click(screen.getByRole("button", { name: "Periksa ulang" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});
