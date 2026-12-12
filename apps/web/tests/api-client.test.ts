import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiRequest, createRequestId } from "@/lib/api/client";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function problemResponse(body: Record<string, unknown>, status = 400) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/problem+json" },
  });
}

describe("apiRequest", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends credentials, a request id, and a JSON body", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    const data = await apiRequest<{ ok: boolean }>("/api/v1/projects", {
      method: "POST",
      body: { name: "Website redesign" },
      requestId: "client-request-1",
    });

    expect(data).toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Headers;

    expect(url).toBe("http://localhost:4000/api/v1/projects");
    expect(init.credentials).toBe("include");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"name":"Website redesign"}');
    expect(headers.get("x-request-id")).toBe("client-request-1");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("accept")).toContain("application/problem+json");
  });

  it("generates a request id when none is provided", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    await apiRequest("/api/v1/ping");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const requestId = (init.headers as Headers).get("x-request-id");

    expect(requestId).toBeTruthy();
    expect(createRequestId()).not.toBe("");
  });

  it("parses problem+json into ApiError", async () => {
    fetchMock.mockResolvedValue(
      problemResponse(
        {
          type: "https://errors.example/forbidden",
          title: "Forbidden",
          status: 403,
          detail: "You cannot access this resource.",
          instance: "/api/v1/projects",
          requestId: "server-request-1",
          errors: [{ path: "name", message: "Required" }],
        },
        403,
      ),
    );

    const error = await apiRequest("/api/v1/projects").catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);

    const apiError = error as ApiError;

    expect(apiError.status).toBe(403);
    expect(apiError.message).toBe("You cannot access this resource.");
    expect(apiError.requestId).toBe("server-request-1");
    expect(apiError.errors).toEqual([{ path: "name", message: "Required" }]);
    expect(apiError.isClientError).toBe(true);
  });

  it("falls back to the response status for malformed problem bodies", async () => {
    fetchMock.mockResolvedValue(
      new Response("not json", {
        status: 502,
        statusText: "Bad Gateway",
        headers: { "content-type": "text/plain" },
      }),
    );

    const error = (await apiRequest("/api/v1/ping").catch((cause: unknown) => cause)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(502);
    expect(error.title).toBe("Bad Gateway");
    expect(error.isClientError).toBe(false);
  });

  it("wraps network failures in ApiError with status 0", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const error = (await apiRequest("/api/v1/ping").catch((cause: unknown) => cause)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.title).toBe("Network Error");
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it("returns undefined for 204 responses", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiRequest("/api/v1/projects/1")).resolves.toBeUndefined();
  });
});
