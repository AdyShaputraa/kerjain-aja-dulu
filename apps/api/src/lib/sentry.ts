import * as Sentry from "@sentry/node";

import { scrubSentryEvent } from "./sentry-scrub.js";

import type { Logger } from "pino";

export interface SentryOptions {
  dsn?: string | undefined;
  environment: string;
  release?: string | undefined;
  tracesSampleRate?: number | undefined;
}

let enabled = false;

export function initSentry(options: SentryOptions, logger: Logger): boolean {
  if (!options.dsn) {
    logger.warn("SENTRY_DSN is not set; Sentry error reporting is disabled");

    return false;
  }

  Sentry.init({
    dsn: options.dsn,
    environment: options.environment,
    release: options.release ?? "kad-api@0.0.0",
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend(event) {
      return scrubSentryEvent(event);
    },
    tracesSampleRate: options.tracesSampleRate ?? 0,
  });

  enabled = true;

  return true;
}

export function captureException(
  error: unknown,
  requestId?: string,
  tags?: Record<string, string>,
): void {
  if (!enabled) {
    return;
  }

  const context = {
    ...(requestId ? { tags: { requestId } } : {}),
    ...(tags ? { tags: { ...(requestId ? { requestId } : {}), ...tags } } : {}),
  };

  Sentry.captureException(error, Object.keys(context).length > 0 ? context : undefined);
}

export function resetSentryForTests(): void {
  enabled = false;
}
