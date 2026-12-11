import express from "express";

import { createLogger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createRequestLogger } from "./middleware/request-logger.js";
import { docsRouter } from "./modules/docs/docs.routes.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { systemRouter } from "./modules/system/system.routes.js";

import type { ReadinessChecks } from "./modules/health/health.service.js";
import type { Logger } from "pino";

export interface CreateAppOptions {
  logger?: Logger;
  readinessChecks?: ReadinessChecks;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  const logger = options.logger ?? createLogger();

  app.disable("x-powered-by");
  app.use(createRequestLogger(logger));
  app.use(express.json({ limit: "1mb" }));
  app.use(createHealthRouter(options.readinessChecks));
  app.use("/api/v1", docsRouter);
  app.use("/api/v1", systemRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
