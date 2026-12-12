import { Router, type Router as ExpressRouter } from "express";

import { logger as defaultLogger } from "../../lib/logger.js";

import { createAuthController } from "./auth.controller.js";
import { createAccessTokenService } from "./auth.jwt.js";
import { createOAuthClients } from "./auth.oauth.js";
import { authRepository } from "./auth.repository.js";
import { createAuthService } from "./auth.service.js";

import type { Mailer } from "../../lib/mailer.js";
import type { AuthController } from "./auth.controller.js";
import type { OAuthClients } from "./auth.oauth.js";
import type { AuthService } from "./auth.service.js";
import type { Logger } from "pino";

export interface AuthRouterOptions {
  service?: AuthService;
  mailer?: Mailer;
  logger?: Logger;
  oauthClients?: OAuthClients;
}

export function createAuthRouter(options: AuthRouterOptions = {}): ExpressRouter {
  let controllerPromise: Promise<AuthController> | undefined;

  async function buildController(): Promise<AuthController> {
    if (options.service) {
      return createAuthController(options.service);
    }

    const { env } = await import("../../env.js");
    const mailer = options.mailer ?? (await import("../../lib/mailer.js")).mailer;
    const oauthClients =
      options.oauthClients ??
      createOAuthClients({
        google:
          env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
            ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
            : undefined,
        github:
          env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
            ? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET }
            : undefined,
      });
    const service = createAuthService({
      repository: authRepository,
      mailer,
      logger: options.logger ?? defaultLogger,
      appUrl: env.APP_URL,
      accessTokens: createAccessTokenService({ secret: env.JWT_ACCESS_SECRET }),
      oauthClients,
    });

    return createAuthController(service, {
      secureCookies: env.NODE_ENV === "production",
      oauthClients,
      webUrl: env.APP_URL,
      apiPublicUrl: env.API_PUBLIC_URL,
    });
  }

  function getController(): Promise<AuthController> {
    controllerPromise ??= buildController().catch((error: unknown) => {
      controllerPromise = undefined;

      throw error;
    });

    return controllerPromise;
  }

  const router = Router();

  router.post("/register", async (request, response) => {
    const controller = await getController();

    await controller.register(request, response);
  });

  router.post("/verify-email", async (request, response) => {
    const controller = await getController();

    await controller.verifyEmail(request, response);
  });

  router.post("/resend-verification", async (request, response) => {
    const controller = await getController();

    await controller.resendVerification(request, response);
  });

  router.post("/login", async (request, response) => {
    const controller = await getController();

    await controller.login(request, response);
  });

  router.post("/logout", async (request, response) => {
    const controller = await getController();

    await controller.logout(request, response);
  });

  router.get("/me", async (request, response) => {
    const controller = await getController();

    await controller.me(request, response);
  });

  router.post("/refresh", async (request, response) => {
    const controller = await getController();

    await controller.refresh(request, response);
  });

  router.post("/forgot-password", async (request, response) => {
    const controller = await getController();

    await controller.forgotPassword(request, response);
  });

  router.post("/reset-password", async (request, response) => {
    const controller = await getController();

    await controller.resetPassword(request, response);
  });

  router.post("/change-password", async (request, response) => {
    const controller = await getController();

    await controller.changePassword(request, response);
  });

  router.get("/oauth/:provider", async (request, response) => {
    const controller = await getController();

    await controller.oauthStart(request, response);
  });

  router.get("/oauth/:provider/callback", async (request, response) => {
    const controller = await getController();

    await controller.oauthCallback(request, response);
  });

  return router;
}
