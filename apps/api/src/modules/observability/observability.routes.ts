import { timingSafeEqual } from "node:crypto";

import { Router, type Router as ExpressRouter } from "express";

import { AppError } from "../../lib/app-error.js";
import { metricsContentType, renderMetrics, type MetricsChecks } from "../../lib/metrics.js";

export interface ObservabilityRouterOptions {
  token?: string | undefined;
  checks?: MetricsChecks | undefined;
}

function tokenMatches(header: string | undefined, expected: string): boolean {
  if (!header?.startsWith("Bearer ")) {
    return false;
  }

  const provided = header.slice("Bearer ".length).trim();

  if (provided.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

async function defaultChecks(): Promise<MetricsChecks> {
  const repository = await import("../health/health.repository.js");

  return {
    database: repository.checkDatabase,
    redis: repository.checkRedis,
  };
}

export function createObservabilityRouter(options: ObservabilityRouterOptions = {}): ExpressRouter {
  const router = Router();

  router.get("/metrics", async (request, response) => {
    if (!options.token) {
      throw new AppError(404, "Not Found", "Metrics are not enabled.", {
        code: "METRICS_DISABLED",
      });
    }

    const authorization = request.headers.authorization;

    if (
      !tokenMatches(typeof authorization === "string" ? authorization : undefined, options.token)
    ) {
      throw new AppError(401, "Unauthorized", "A valid metrics token is required.", {
        code: "METRICS_UNAUTHORIZED",
      });
    }

    const checks = options.checks ?? (await defaultChecks());
    const body = await renderMetrics(checks);

    response.status(200).type(metricsContentType()).send(body);
  });

  return router;
}
