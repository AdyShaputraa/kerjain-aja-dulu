import { describe, expect, it } from "vitest";

import { scrubSentryEvent, stripUrlQuery } from "@/lib/sentry/scrub";

describe("stripUrlQuery", () => {
  it("removes query strings and hashes", () => {
    expect(stripUrlQuery("https://example.com/reset?token=secret#top")).toBe(
      "https://example.com/reset",
    );
    expect(stripUrlQuery("/projects/1?tab=members")).toBe("/projects/1");
    expect(stripUrlQuery("/projects/1")).toBe("/projects/1");
  });
});

describe("scrubSentryEvent", () => {
  it("removes request, user, and breadcrumb PII", () => {
    const event = {
      request: {
        url: "https://app.example/projects?token=secret",
        query_string: "token=secret",
        cookies: { session: "abc" },
        headers: { authorization: "Bearer secret" },
        data: { password: "secret" },
      },
      user: { id: "1", email: "admin@example.com", ip_address: "10.0.0.1" },
      breadcrumbs: [
        {
          data: {
            url: "https://app.example/projects?token=secret",
            from: "/login?next=/projects",
            to: "/projects?tab=members",
            label: "navigate",
          },
        },
      ],
    };

    const scrubbed = scrubSentryEvent(event);

    expect(scrubbed.request).toEqual({ url: "https://app.example/projects" });
    expect("user" in scrubbed).toBe(false);
    expect(scrubbed.breadcrumbs).toEqual([
      {
        data: {
          url: "https://app.example/projects",
          from: "/login",
          to: "/projects",
          label: "navigate",
        },
      },
    ]);
  });

  it("leaves events without sensitive fields untouched", () => {
    const event = {
      message: "Safe event",
      breadcrumbs: [] as { data?: Record<string, unknown> }[],
    };

    expect(scrubSentryEvent(event)).toEqual({
      message: "Safe event",
      breadcrumbs: [],
    });
  });
});
