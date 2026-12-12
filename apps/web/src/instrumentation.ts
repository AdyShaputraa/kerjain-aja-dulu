import * as Sentry from "@sentry/nextjs";

export async function register() {
  const runtime = process.env["NEXT_RUNTIME"];

  if (runtime === "nodejs" || runtime === "edge") {
    const { initWebSentry } = await import("./lib/sentry/init");

    initWebSentry();
  }
}

export const onRequestError = Sentry.captureRequestError;
