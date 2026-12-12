import { createHash } from "node:crypto";

import { AppError } from "../lib/app-error.js";
import { toProblemDetails } from "../lib/problem-details.js";

import type { RateLimitDecision, RateLimiter } from "../lib/rate-limit.js";
import type { Request, RequestHandler } from "express";

export interface RateLimitRule {
  limiter: RateLimiter;
  key: (request: Request) => string | null;
}

export function hashRateLimitKey(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

export function ipRateLimitKey(request: Request): string {
  return request.ip || request.socket.remoteAddress || "unknown";
}

export function emailRateLimitKey(request: Request): string | null {
  const email: unknown = (request.body as { email?: unknown } | undefined)?.email;

  return typeof email === "string" && email.trim().length > 0
    ? hashRateLimitKey(email.trim().toLowerCase())
    : null;
}

export function createRateLimitMiddleware(rules: RateLimitRule[]): RequestHandler {
  return async (request, response, next) => {
    try {
      let blocked: RateLimitDecision | null = null;

      for (const rule of rules) {
        const key = rule.key(request);

        if (!key) {
          continue;
        }

        const decision = await rule.limiter.consume(key);

        if (!decision.allowed) {
          if (!blocked || decision.retryAfterSeconds > blocked.retryAfterSeconds) {
            blocked = decision;
          }
        }
      }

      if (blocked) {
        const problem = toProblemDetails(
          new AppError(429, "Too Many Requests", "Too many attempts. Try again later.", {
            code: "RATE_LIMITED",
          }),
          request,
        );

        response.setHeader("Retry-After", String(blocked.retryAfterSeconds));
        response.status(problem.status).type("application/problem+json").json(problem);

        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
