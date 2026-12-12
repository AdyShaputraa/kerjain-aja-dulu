import * as Sentry from "@sentry/nextjs";

import { scrubSentryEvent } from "./scrub";

import { env } from "@/env";

let initialized = false;

export function initWebSentry(): boolean {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;

  if (!dsn) {
    return false;
  }

  if (initialized) {
    return true;
  }

  Sentry.init({
    dsn,
    enabled: true,
    environment: process.env.NODE_ENV ?? "development",
    release: "kad-web@0.0.0",
    tracesSampleRate: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: scrubSentryEvent,
  });

  initialized = true;

  return true;
}
