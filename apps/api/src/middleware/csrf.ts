import { timingSafeEqual } from "node:crypto";

import { AppError } from "../lib/app-error.js";
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, REFRESH_COOKIE_NAME } from "../lib/contracts/auth.js";

import type { RequestHandler } from "express";

function matches(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

/**
 * Double-submit CSRF protection for cookie-based endpoints. Requests without a
 * refresh cookie are harmless no-ops and pass through.
 */
export const requireCsrf: RequestHandler = (request, _response, next) => {
  const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME];

  if (!refreshToken) {
    next();

    return;
  }

  const cookieToken = request.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const header = request.headers[CSRF_HEADER_NAME];
  const headerToken = Array.isArray(header) ? header[0] : header;

  if (!cookieToken || !headerToken || !matches(cookieToken, headerToken)) {
    next(
      new AppError(403, "Forbidden", "The CSRF token is missing or invalid.", {
        code: "INVALID_CSRF_TOKEN",
      }),
    );

    return;
  }

  next();
};
