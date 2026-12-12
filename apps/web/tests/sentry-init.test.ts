import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { init } = vi.hoisted(() => ({ init: vi.fn() }));

vi.mock("@sentry/nextjs", () => ({
  init,
}));

const dsn = "https://public@example.com/1";

describe("initWebSentry", () => {
  beforeEach(() => {
    init.mockClear();
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not initialize without a DSN", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:4000");

    const { initWebSentry } = await import("@/lib/sentry/init");

    expect(initWebSentry()).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it("initializes once with PII collection disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", dsn);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:4000");

    const { initWebSentry } = await import("@/lib/sentry/init");

    expect(initWebSentry()).toBe(true);
    expect(initWebSentry()).toBe(true);
    expect(init).toHaveBeenCalledOnce();

    const options = init.mock.calls[0]?.[0] as Record<string, unknown>;

    expect(options["dsn"]).toBe(dsn);
    expect(options["tracesSampleRate"]).toBe(0);
    expect(options["dataCollection"]).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
    expect(options["beforeSend"]).toBeTypeOf("function");
  });
});
