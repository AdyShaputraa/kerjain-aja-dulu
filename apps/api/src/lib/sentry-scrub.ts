import { redactSensitiveUrl } from "./url-redaction.js";

interface SentryBreadcrumb {
  data?: Record<string, unknown> | undefined;
}

interface SentryUrlEvent {
  request?: { url?: string | undefined } | undefined;
  breadcrumbs?: SentryBreadcrumb[] | undefined;
}

/**
 * Sentry captures the request URL and fetch breadcrumbs even when query params
 * are disabled. Scrub invitation tokens and OAuth credentials from both so a
 * one-time secret cannot be replayed from the error tracker.
 */
export function scrubSentryEvent<T extends SentryUrlEvent>(event: T): T {
  if (event.request?.url) {
    event.request.url = redactSensitiveUrl(event.request.url);
  }

  for (const breadcrumb of event.breadcrumbs ?? []) {
    const url = breadcrumb.data?.["url"];

    if (typeof url === "string") {
      breadcrumb.data = breadcrumb.data ?? {};
      breadcrumb.data["url"] = redactSensitiveUrl(url);
    }
  }

  return event;
}
