import {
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

import type { AuthService } from "./auth.service.js";
import type { CookieOptions, Request, Response } from "express";

export interface AuthController {
  register(request: Request, response: Response): Promise<void>;
  verifyEmail(request: Request, response: Response): Promise<void>;
  resendVerification(request: Request, response: Response): Promise<void>;
  login(request: Request, response: Response): Promise<void>;
  logout(request: Request, response: Response): Promise<void>;
  me(request: Request, response: Response): Promise<void>;
  refresh(request: Request, response: Response): Promise<void>;
  forgotPassword(request: Request, response: Response): Promise<void>;
  resetPassword(request: Request, response: Response): Promise<void>;
  changePassword(request: Request, response: Response): Promise<void>;
}

export interface AuthControllerOptions {
  secureCookies?: boolean;
}

function readAccessToken(request: Request): string {
  const header = request.headers.authorization;

  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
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
  };
  const clearCookieOptions: CookieOptions = {
    httpOnly: cookieOptions.httpOnly,
    secure: cookieOptions.secure,
    sameSite: cookieOptions.sameSite,
    path: cookieOptions.path,
  };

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
      const result = await service.login(input);

      response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
        ...cookieOptions,
        maxAge: REFRESH_TOKEN_TTL_MS,
      });
      response.status(200).json({
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
        user: result.user,
      });
    },

    async logout(request: Request, response: Response): Promise<void> {
      const refreshToken = request.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;

      await service.logout(refreshToken);
      response.clearCookie(REFRESH_COOKIE_NAME, clearCookieOptions);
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
        response.status(200).json({
          accessToken: result.accessToken,
          tokenType: "Bearer",
          expiresIn: result.expiresIn,
        });
      } catch (error) {
        response.clearCookie(REFRESH_COOKIE_NAME, clearCookieOptions);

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
  };
}
