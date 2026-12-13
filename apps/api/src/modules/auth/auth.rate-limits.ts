import {
  createRateLimitMiddleware,
  emailRateLimitKey,
  ipRateLimitKey,
} from "../../middleware/rate-limit.js";

import type { RateLimiter } from "../../lib/rate-limit.js";
import type { RequestHandler } from "express";

export interface RateLimiterConfig {
  limit: number;
  windowSeconds: number;
  prefix: string;
}

export type RateLimiterFactory = (config: RateLimiterConfig) => RateLimiter;

export interface AuthRateLimiters {
  register: RequestHandler;
  login: RequestHandler;
  forgot: RequestHandler;
  reset: RequestHandler;
  refresh: RequestHandler;
  resend: RequestHandler;
  changePassword: RequestHandler;
}

export function createAuthRateLimiters(createLimiter: RateLimiterFactory): AuthRateLimiters {
  return {
    register: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 10,
          windowSeconds: 60,
          prefix: "auth:register:ip",
        }),
        key: ipRateLimitKey,
      },
      {
        limiter: createLimiter({
          limit: 3,
          windowSeconds: 60 * 60,
          prefix: "auth:register:email",
        }),
        key: emailRateLimitKey,
      },
    ]),
    login: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 20,
          windowSeconds: 60,
          prefix: "auth:login:ip",
        }),
        key: ipRateLimitKey,
      },
      {
        limiter: createLimiter({
          limit: 10,
          windowSeconds: 60,
          prefix: "auth:login:email",
        }),
        key: emailRateLimitKey,
      },
    ]),
    forgot: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 10,
          windowSeconds: 60,
          prefix: "auth:forgot:ip",
        }),
        key: ipRateLimitKey,
      },
      {
        limiter: createLimiter({
          limit: 5,
          windowSeconds: 15 * 60,
          prefix: "auth:forgot:email",
        }),
        key: emailRateLimitKey,
      },
    ]),
    reset: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 10,
          windowSeconds: 60,
          prefix: "auth:reset:ip",
        }),
        key: ipRateLimitKey,
      },
    ]),
    refresh: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 60,
          windowSeconds: 60,
          prefix: "auth:refresh:ip",
        }),
        key: ipRateLimitKey,
      },
    ]),
    resend: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 10,
          windowSeconds: 60,
          prefix: "auth:resend:ip",
        }),
        key: ipRateLimitKey,
      },
      {
        limiter: createLimiter({
          limit: 5,
          windowSeconds: 60 * 60,
          prefix: "auth:resend:email",
        }),
        key: emailRateLimitKey,
      },
    ]),
    changePassword: createRateLimitMiddleware([
      {
        limiter: createLimiter({
          limit: 10,
          windowSeconds: 60,
          prefix: "auth:change-password:ip",
        }),
        key: ipRateLimitKey,
      },
    ]),
  };
}
