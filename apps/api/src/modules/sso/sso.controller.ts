import {
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
} from "../../lib/contracts/auth.js";
import { updateSsoConfigRequestSchema } from "../../lib/contracts/sso.js";
import { createOpaqueToken } from "../../lib/tokens.js";

import { SSO_FLOW_COOKIE, SSO_FLOW_TTL_MS } from "./sso.flow.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { SsoLoginService } from "./sso-login.service.js";
import type { SsoAdminService } from "./sso.service.js";
import type { CookieOptions, Request, Response } from "express";

export interface SsoAdminController {
  getCurrent(context: AuthContext, response: Response): Promise<void>;
  updateCurrent(context: AuthContext, request: Request, response: Response): Promise<void>;
  testCurrent(context: AuthContext, response: Response): Promise<void>;
}

export interface SsoAuthControllerOptions {
  secureCookies?: boolean;
  cookieDomain?: string;
  webUrl?: string;
}

export interface SsoAuthController {
  publicStatus(request: Request, response: Response): Promise<void>;
  startOidc(request: Request, response: Response): Promise<void>;
  callbackOidc(request: Request, response: Response): Promise<void>;
  startSaml(request: Request, response: Response): Promise<void>;
  acs(request: Request, response: Response): Promise<void>;
  metadata(request: Request, response: Response): Promise<void>;
}

export function createSsoAdminController(service: SsoAdminService): SsoAdminController {
  return {
    async getCurrent(context, response) {
      response.status(200).json({ sso: await service.getCurrent(context) });
    },

    async updateCurrent(context, request, response) {
      const input = updateSsoConfigRequestSchema.parse(request.body);
      const sso = await service.updateCurrent(context, input);

      response.status(200).json({ sso });
    },

    async testCurrent(context, response) {
      response.status(200).json(await service.testCurrent(context));
    },
  };
}

function param(request: Request, name: string): string {
  const value = request.params[name];

  return typeof value === "string" ? value : "";
}

export function createSsoAuthController(
  service: SsoLoginService,
  options: SsoAuthControllerOptions = {},
): SsoAuthController {
  const secureCookies = options.secureCookies ?? process.env["NODE_ENV"] === "production";
  const webUrl = (options.webUrl ?? "http://localhost:3000").replace(/\/+$/, "");
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "lax",
    path: "/",
    ...(options.cookieDomain ? { domain: options.cookieDomain } : {}),
  };
  const csrfCookieOptions: CookieOptions = { ...cookieOptions, httpOnly: false };
  const flowCookieOptions: CookieOptions = {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "lax",
    path: "/api/v1/auth/sso",
  };

  function clearFlow(response: Response): void {
    response.clearCookie(SSO_FLOW_COOKIE, flowCookieOptions);
  }

  function setFlow(response: Response, flow: string): void {
    response.cookie(SSO_FLOW_COOKIE, flow, { ...flowCookieOptions, maxAge: SSO_FLOW_TTL_MS });
  }

  function setSessionCookies(response: Response, session: { refreshToken: string }): void {
    response.cookie(REFRESH_COOKIE_NAME, session.refreshToken, {
      ...cookieOptions,
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
    response.cookie(CSRF_COOKIE_NAME, createOpaqueToken(), {
      ...csrfCookieOptions,
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
  }

  function redirectToLogin(response: Response, code: string): void {
    response.redirect(`${webUrl}/login?error=${encodeURIComponent(code)}`);
  }

  return {
    async publicStatus(request, response) {
      const sso = await service.publicStatus(param(request, "orgSlug"));

      response.status(200).json({ sso });
    },

    async startOidc(request, response) {
      try {
        const result = await service.startOidc(param(request, "orgSlug"));

        setFlow(response, result.flow);
        response.redirect(result.redirectUrl);
      } catch (error) {
        const code = errorCode(error);

        if (!code) {
          throw error;
        }

        redirectToLogin(response, code);
      }
    },

    async callbackOidc(request, response) {
      const flowCookie = request.cookies?.[SSO_FLOW_COOKIE] as string | undefined;
      const state = typeof request.query["state"] === "string" ? request.query["state"] : "";
      const code = typeof request.query["code"] === "string" ? request.query["code"] : "";

      clearFlow(response);

      if (request.query["error"] !== undefined) {
        redirectToLogin(response, "SSO_LOGIN_FAILED");

        return;
      }

      if (code.length === 0) {
        redirectToLogin(response, "INVALID_SSO_CALLBACK");

        return;
      }

      try {
        const result = await service.completeOidc({
          organizationSlug: param(request, "orgSlug"),
          code,
          state,
          flowCookie,
        });

        setSessionCookies(response, result.session);
        response.redirect(result.redirectUrl);
      } catch (error) {
        const code = errorCode(error);

        if (!code) {
          throw error;
        }

        redirectToLogin(response, code);
      }
    },

    async startSaml(request, response) {
      try {
        const result = await service.startSaml(param(request, "orgSlug"));

        setFlow(response, result.flow);
        response.redirect(result.redirectUrl);
      } catch (error) {
        const code = errorCode(error);

        if (!code) {
          throw error;
        }

        redirectToLogin(response, code);
      }
    },

    async acs(request, response) {
      const flowCookie = request.cookies?.[SSO_FLOW_COOKIE] as string | undefined;
      const body = (request.body ?? {}) as Record<string, string>;
      const relayState = typeof body["RelayState"] === "string" ? body["RelayState"] : "";

      clearFlow(response);

      try {
        const result = await service.completeSaml({
          organizationSlug: param(request, "orgSlug"),
          relayState,
          flowCookie,
          body,
        });

        setSessionCookies(response, result.session);
        response.redirect(result.redirectUrl);
      } catch (error) {
        const code = errorCode(error);

        if (!code) {
          throw error;
        }

        redirectToLogin(response, code);
      }
    },

    async metadata(request, response) {
      const xml = await service.samlMetadata(param(request, "orgSlug"));

      response.status(200).type("application/samlmetadata+xml").send(xml);
    },
  };
}

function errorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) {
    return null;
  }

  const code = (error as { code?: unknown }).code;

  if (typeof code !== "string" || !code.startsWith("SSO_")) {
    return null;
  }

  return code;
}
