import { Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createLogger } from "../src/lib/logger";
import { captureException, initSentry, resetSentryForTests } from "../src/lib/sentry";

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
});
