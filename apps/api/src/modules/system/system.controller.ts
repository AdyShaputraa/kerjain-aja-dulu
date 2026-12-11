import { getSystemStatus } from "./system.service.js";

import type { Request, Response } from "express";

export function getSystemStatusController(_req: Request, res: Response): void {
  res.status(200).json(getSystemStatus());
}
