import { timingSafeEqual } from "node:crypto";

import { AppError } from "../../lib/app-error.js";
import {
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
  changePasswordRequestSchema,
  forgotPasswordRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  resendVerificationRequestSchema,
  resetPasswordRequestSchema,
  verifyEmailRequestSchema,
} from "../../lib/contracts/auth.js";
import { twoFactorChallengeRequestSchema } from "../../lib/contracts/two-factor.js";

import {
  OAuthProviderError,
  createOAuthState,
  createPkcePair,
  isOAuthProvider,
} from "./auth.oauth.js";
import { OAuthFlowError } from "./auth.service.js";
import { createOpaqueToken } from "./auth.tokens.js";

import type { OAuthClients } from "./auth.oauth.js";
import type { AuthService } from "./auth.service.js";
import type { CookieOptions, Request, Response } from "express";

const OAUTH_STATE_COOKIE = "kad_oauth_state";
const OAUTH_VERIFIER_COOKIE = "kad_oauth_verifier";
const OAUTH_COOKIE_PATH = "/api/v1/auth/oauth";
const OAUTH_FLOW_TTL_MS = 10 * 60 * 1000;

export interface AuthController {
  register(request: Request, response: Response): Promise<void>;
  verifyEmail(request: Request, response: Response): Promise<void>;
  resendVerification(request: Request, response: Response): Promise<void>;
  login(request: Request, response: Response): Promise<void>;
  twoFactorChallenge(request: Request, response: Response): Promise<void>;
  logout(request: Request, response: Response): Promise<void>;
  me(request: Request, response: Response): Promise<void>;
  refresh(request: Request, response: Response): Promise<void>;
  forgotPassword(request: Request, response: Response): Promise<void>;
  resetPassword(request: Request, response: Response): Promise<void>;
  changePassword(request: Request, response: Response): Promise<void>;
  oauthStart(request: Request, response: Response): Promise<void>;
  oauthCallback(request: Request, response: Response): Promise<void>;
}

export interface TwoFactorChallengeVerifier {
  verifyChallenge(input: {
    challengeToken: string;
    code?: string;
    recoveryCode?: string;
  }): Promise<{ userId: string }>;
}

export interface AuthControllerOptions {
  secureCookies?: boolean;
  cookieDomain?: string;
  oauthClients?: OAuthClients;
  webUrl?: string;
  apiPublicUrl?: string;
  twoFactor?: TwoFactorChallengeVerifier;
}

function readAccessToken(request: Request): string {
  const header = request.headers.authorization;

  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
}

function stateMatches(value: unknown, expected: string): boolean {
  if (typeof value !== "string" || value.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(value), Buffer.from(expected));
}

export function createAuthController(
  service: AuthService,
  options: AuthControllerOptions = {},
): AuthController {
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: options.secureCookies ?? process.env["NODE_ENV"] === "production",
    sameSite: "lax",
    path: "/",
    ...(options.cookieDomain ? { domain: options.cookieDomain } : {}),
  };
  const clearCookieOptions: CookieOptions = {
    httpOnly: cookieOptions.httpOnly,
    secure: cookieOptions.secure,
    sameSite: cookieOptions.sameSite,
    path: cookieOptions.path,
    ...(cookieOptions.domain ? { domain: cookieOptions.domain } : {}),
  };
  const csrfCookieOptions: CookieOptions = {
    ...cookieOptions,
    httpOnly: false,
  };
  const clearCsrfCookieOptions: CookieOptions = {
    ...clearCookieOptions,
    httpOnly: false,
  };
  const oauthClients = options.oauthClients ?? {};
  const twoFactor = options.twoFactor;
  const webUrl = (options.webUrl ?? "http://localhost:3000").replace(/\/+$/, "");
  const apiPublicUrl = (options.apiPublicUrl ?? "http://localhost:4000").replace(/\/+$/, "");
  const oauthCookieBase: CookieOptions = {
    httpOnly: true,
    secure: cookieOptions.secure,
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
  };
  const oauthCookieOptions: CookieOptions = {
    ...oauthCookieBase,
    maxAge: OAUTH_FLOW_TTL_MS,
  };

  function clearOAuthCookies(response: Response): void {
    response.clearCookie(OAUTH_STATE_COOKIE, oauthCookieBase);
    response.clearCookie(OAUTH_VERIFIER_COOKIE, oauthCookieBase);
  }

  function setCsrfCookie(response: Response): string {
    const token = createOpaqueToken();

    response.cookie(CSRF_COOKIE_NAME, token, {
      ...csrfCookieOptions,
      maxAge: REFRESH_TOKEN_TTL_MS,
    });

    return token;
  }

  function clearCsrfCookie(response: Response): void {
    response.clearCookie(CSRF_COOKIE_NAME, clearCsrfCookieOptions);
  }

  return {
    async register(request: Request, response: Response): Promise<void> {
      const input = registerRequestSchema.parse(request.body);
      const result = await service.register(input);

      response.status(201).json(result);
    },

    async verifyEmail(request: Request, response: Response): Promise<void> {
      const input = verifyEmailRequestSchema.parse(request.body);
      const result = await service.verifyEmail(input);

      response.status(200).json(result);
    },

    async resendVerification(request: Request, response: Response): Promise<void> {
      const input = resendVerificationRequestSchema.parse(request.body);
      const result = await service.resendVerification(input);

      response.status(202).json(result);
    },

    async login(request: Request, response: Response): Promise<void> {
      const input = loginRequestSchema.parse(request.body);
      const result = await service.login(input, {
        ip: request.ip ?? null,
        userAgent: request.headers["user-agent"] ?? null,
      });

      if ("twoFactorRequired" in result) {
        response.status(202).json(result);

        return;
      }

      response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
        ...cookieOptions,
        maxAge: REFRESH_TOKEN_TTL_MS,
      });
      const csrfToken = setCsrfCookie(response);

      response.status(200).json({
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
        csrfToken,
        user: result.user,
      });
    },

    async twoFactorChallenge(request: Request, response: Response): Promise<void> {
      if (!twoFactor) {
        throw new AppError(404, "Not Found", "Two-factor authentication is not enabled.", {
          code: "TWO_FACTOR_NOT_CONFIGURED",
        });
      }

      const input = twoFactorChallengeRequestSchema.parse(request.body);
      const result = await twoFactor.verifyChallenge(input);
      const session = await service.completeTwoFactorLogin(result.userId);

      response.cookie(REFRESH_COOKIE_NAME, session.refreshToken, {
        ...cookieOptions,
        maxAge: REFRESH_TOKEN_TTL_MS,
      });
      const csrfToken = setCsrfCookie(response);

      response.status(200).json({
        accessToken: session.accessToken,
        tokenType: "Bearer",
        expiresIn: session.expiresIn,
        csrfToken,
        user: session.user,
      });
    },

    async logout(request: Request, response: Response): Promise<void> {
      const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;

      await service.logout(refreshToken);
      response.clearCookie(REFRESH_COOKIE_NAME, clearCookieOptions);
      clearCsrfCookie(response);
      response.status(204).send();
    },

    async me(request: Request, response: Response): Promise<void> {
      const result = await service.me(readAccessToken(request));

      response.status(200).json(result);
    },

    async refresh(request: Request, response: Response): Promise<void> {
      const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;

      try {
        const result = await service.refresh(refreshToken);

        response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
          ...cookieOptions,
          maxAge: REFRESH_TOKEN_TTL_MS,
        });
        const csrfToken = setCsrfCookie(response);

        response.status(200).json({
          accessToken: result.accessToken,
          tokenType: "Bearer",
          expiresIn: result.expiresIn,
          csrfToken,
        });
      } catch (error) {
        response.clearCookie(REFRESH_COOKIE_NAME, clearCookieOptions);
        clearCsrfCookie(response);

        throw error;
      }
    },

    async forgotPassword(request: Request, response: Response): Promise<void> {
      const input = forgotPasswordRequestSchema.parse(request.body);
      const result = await service.forgotPassword(input);

      response.status(202).json(result);
    },

    async resetPassword(request: Request, response: Response): Promise<void> {
      const input = resetPasswordRequestSchema.parse(request.body);
      const result = await service.resetPassword(input);

      response.status(200).json(result);
    },

    async changePassword(request: Request, response: Response): Promise<void> {
      const input = changePasswordRequestSchema.parse(request.body);
      const result = await service.changePassword(readAccessToken(request), input);

      response.status(200).json(result);
    },

    async oauthStart(request: Request, response: Response): Promise<void> {
      const rawProvider = request.params["provider"];
      const provider = typeof rawProvider === "string" ? rawProvider : "";

      if (!isOAuthProvider(provider)) {
        throw new AppError(404, "Not Found", "Unknown OAuth provider.", {
          code: "OAUTH_PROVIDER_NOT_FOUND",
        });
      }

      const client = oauthClients[provider];

      if (!client) {
        throw new AppError(404, "Not Found", "This OAuth provider is not configured.", {
          code: "OAUTH_NOT_CONFIGURED",
        });
      }

      const state = createOAuthState();
      const pkce = createPkcePair();
      const redirectUri = `${apiPublicUrl}/api/v1/auth/oauth/${provider}/callback`;

      response.cookie(OAUTH_STATE_COOKIE, `${provider}:${state}`, oauthCookieOptions);
      response.cookie(OAUTH_VERIFIER_COOKIE, pkce.verifier, oauthCookieOptions);
      response.redirect(
        client.createAuthorizationUrl({
          state,
          codeChallenge: pkce.challenge,
          redirectUri,
        }),
      );
    },

    async oauthCallback(request: Request, response: Response): Promise<void> {
      const rawProvider = request.params["provider"];
      const provider = typeof rawProvider === "string" ? rawProvider : "";

      if (!isOAuthProvider(provider)) {
        throw new AppError(404, "Not Found", "Unknown OAuth provider.", {
          code: "OAUTH_PROVIDER_NOT_FOUND",
        });
      }

      const client = oauthClients[provider];

      if (!client) {
        throw new AppError(404, "Not Found", "This OAuth provider is not configured.", {
          code: "OAUTH_NOT_CONFIGURED",
        });
      }

      const state = typeof request.query["state"] === "string" ? request.query["state"] : "";
      const code = typeof request.query["code"] === "string" ? request.query["code"] : "";
      const stateCookie = request.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;
      const verifier = request.cookies?.[OAUTH_VERIFIER_COOKIE] as string | undefined;

      clearOAuthCookies(response);

      if (
        !stateMatches(stateCookie, `${provider}:${state}`) ||
        typeof verifier !== "string" ||
        verifier.length === 0
      ) {
        throw new AppError(400, "Bad Request", "The OAuth state is invalid or has expired.", {
          code: "INVALID_OAUTH_STATE",
        });
      }

      if (request.query["error"] !== undefined) {
        response.redirect(`${webUrl}/login?error=oauth_denied`);

        return;
      }

      if (code.length === 0) {
        throw new AppError(400, "Bad Request", "The OAuth callback is missing a code.", {
          code: "INVALID_OAUTH_CALLBACK",
        });
      }

      try {
        const result = await service.oauthCallback(provider, {
          code,
          codeVerifier: verifier,
          redirectUri: `${apiPublicUrl}/api/v1/auth/oauth/${provider}/callback`,
        });

        response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
          ...cookieOptions,
          maxAge: REFRESH_TOKEN_TTL_MS,
        });
        setCsrfCookie(response);
        response.redirect(`${webUrl}/auth/callback?status=ok`);
      } catch (error) {
        if (error instanceof OAuthFlowError) {
          response.redirect(`${webUrl}/login?error=${error.code}`);

          return;
        }

        if (error instanceof OAuthProviderError) {
          response.redirect(`${webUrl}/login?error=oauth_failed`);

          return;
        }

        throw error;
      }
    },
  };
}
