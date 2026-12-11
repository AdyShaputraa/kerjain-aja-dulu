import { AppError } from "../lib/app-error.js";
import { logger as defaultLogger } from "../lib/logger.js";
import { statusFromError, toProblemDetails } from "../lib/problem-details.js";
import { captureException } from "../lib/sentry.js";

import type { ErrorRequestHandler, RequestHandler } from "express";
import type { Logger } from "pino";

export const notFoundHandler: RequestHandler = (request, response) => {
  const problem = toProblemDetails(
    new AppError(404, "Not Found", "The requested resource was not found."),
    request,
  );

  response.status(problem.status).type("application/problem+json").json(problem);
};

export const errorHandler: ErrorRequestHandler = (error, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const status = statusFromError(error);
  const problem = toProblemDetails(error, request);
  const log = (request as typeof request & { log?: Logger }).log ?? defaultLogger;

  if (status >= 500) {
    captureException(error, problem.requestId);
    log.error({ err: error, requestId: problem.requestId }, "request failed");
  } else {
    log.warn({ err: error, requestId: problem.requestId }, "request rejected");
  }

  response.status(problem.status).type("application/problem+json").json(problem);
};
