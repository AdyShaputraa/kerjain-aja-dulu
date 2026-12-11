import { getLiveness, getReadiness } from "./health.service.js";

import type { ReadinessChecks } from "./health.service.js";
import type { Request, Response } from "express";

export function getHealthController(_request: Request, response: Response): void {
  response.status(200).json(getLiveness());
}

export async function getReadyController(
  _request: Request,
  response: Response,
  checks: ReadinessChecks,
): Promise<void> {
  const readiness = await getReadiness(checks);

  response.status(readiness.status === "ok" ? 200 : 503).json(readiness);
}
