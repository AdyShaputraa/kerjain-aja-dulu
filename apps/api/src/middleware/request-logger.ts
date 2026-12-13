import { randomUUID } from "node:crypto";

import { pinoHttp, stdSerializers } from "pino-http";

import { redactSensitiveRecord, redactSensitiveUrl } from "../lib/url-redaction.js";

import type { RequestHandler } from "express";
import type { Logger } from "pino";

const REQUEST_ID_HEADER = "x-request-id";

export function createRequestLogger(logger: Logger): RequestHandler {
  const middleware = pinoHttp({
    logger,
    genReqId(request, response) {
      const header = request.headers[REQUEST_ID_HEADER];
      const candidate = Array.isArray(header) ? header[0] : header;
      const requestId =
        typeof candidate === "string" && candidate.trim().length > 0
          ? candidate.trim()
          : randomUUID();

      response.setHeader("X-Request-Id", requestId);

      return requestId;
    },
    serializers: {
      req(request) {
        const serialized = stdSerializers.req(request);
        const details = serialized as typeof serialized & {
          query?: unknown;
          params?: unknown;
        };

        return {
          ...details,
          url: redactSensitiveUrl(serialized.url),
          ...(details.query ? { query: redactSensitiveRecord(details.query) } : {}),
          ...(details.params ? { params: redactSensitiveRecord(details.params) } : {}),
        };
      },
    },
    customLogLevel(_request, response, error) {
      if (error || response.statusCode >= 500) {
        return "error";
      }

      if (response.statusCode >= 400) {
        return "warn";
      }

      return "info";
    },
  });

  return middleware as unknown as RequestHandler;
}
