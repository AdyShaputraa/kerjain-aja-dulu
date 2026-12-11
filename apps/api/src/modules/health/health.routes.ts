import { Router, type Request, type Response, type Router as ExpressRouter } from "express";

import { getHealthController, getReadyController } from "./health.controller.js";

import type { ReadinessChecks } from "./health.service.js";

async function defaultChecks(): Promise<ReadinessChecks> {
  const repository = await import("./health.repository.js");

  return {
    database: repository.checkDatabase,
    redis: repository.checkRedis,
  };
}

export function createHealthRouter(checks?: ReadinessChecks): ExpressRouter {
  const router = Router();

  router.get("/health", getHealthController);
  router.get("/ready", async (request: Request, response: Response) => {
    const resolved = checks ?? (await defaultChecks());

    await getReadyController(request, response, resolved);
  });

  return router;
}
