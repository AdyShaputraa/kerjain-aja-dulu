import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createLogger } from "../src/lib/logger";
import { captureException, initSentry, resetSentryForTests } from "../src/lib/sentry";
import { scrubSentryEvent } from "../src/lib/sentry-scrub";

function createCapturingLogger() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const logger = createLogger({ level: "warn" }, stream);

  return {
    logger,
    entries: () =>
      lines
        .join("")
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

describe("sentry integration", () => {
  it("keeps the app running and logs a warning when the DSN is missing", () => {
    resetSentryForTests();
    const { logger, entries } = createCapturingLogger();

    expect(initSentry({ environment: "test" }, logger)).toBe(false);

    expect(entries()).toContainEqual(
      expect.objectContaining({
        level: 40,
        msg: "SENTRY_DSN is not set; Sentry error reporting is disabled",
      }),
    );
  });

  it("does not send events while Sentry is disabled", () => {
    resetSentryForTests();

    expect(() => captureException(new Error("boom"), "request-1")).not.toThrow();
  });

  it("scrubs invitation and OAuth secrets from event URLs", () => {
    const event = scrubSentryEvent({
      request: {
        url: "https://api.example.com/api/v1/invitations/super-secret-token?token=reset-secret",
      },
      breadcrumbs: [
        {
          data: {
            url: "https://api.example.com/api/v1/auth/oauth/google/callback?code=secret-code&state=secret-state",
          },
        },
      ],
    });

    const serialized = JSON.stringify(event);

    expect(serialized).not.toContain("super-secret-token");
    expect(serialized).not.toContain("reset-secret");
    expect(serialized).not.toContain("secret-code");
    expect(serialized).not.toContain("secret-state");
    expect(serialized).toContain("invitations/[redacted]");
    expect(serialized).toContain("code=[redacted]");
  });
});
