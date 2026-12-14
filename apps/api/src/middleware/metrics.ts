import { observeHttpRequest } from "../lib/metrics.js";

import type { RequestHandler } from "express";

function routeLabel(baseUrl: string, routePath: string | undefined): string {
  if (!routePath) {
    return "unmatched";
  }

  return `${baseUrl}${routePath}`;
}

export function createMetricsMiddleware(): RequestHandler {
  return (request, response, next) => {
    const startedAt = process.hrtime.bigint();

    response.once("finish", () => {
      const durationSeconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000_000;

      observeHttpRequest({
        method: request.method,
        route: routeLabel(request.baseUrl, request.route?.path),
        status: response.statusCode,
        durationSeconds,
      });
    });

    next();
  };
}
