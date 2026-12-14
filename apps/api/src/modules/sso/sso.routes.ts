import express, { Router } from "express";

import { env } from "../../env.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createSsoAdminController, createSsoAuthController } from "./sso.controller.js";
import { createDefaultSsoAdminService, createDefaultSsoLoginService } from "./sso.factory.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { SsoLoginService } from "./sso-login.service.js";
import type { SsoAdminController, SsoAuthController } from "./sso.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let adminServicesPromise:
  Promise<{ controller: SsoAdminController; tenant: TenantService }> | undefined;

async function getAdminServices() {
  adminServicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();

    return {
      controller: createSsoAdminController(createDefaultSsoAdminService()),
      tenant,
    };
  })();

  return adminServicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getAdminServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createOrganizationSsoRouter(): ExpressRouter {
  const router = Router();

  router.get("/current/sso", async (request, response) => {
    const { controller } = await getAdminServices();
    const context = await contextFor(request);

    await controller.getCurrent(context, response);
  });

  router.put("/current/sso", async (request, response) => {
    const { controller } = await getAdminServices();
    const context = await contextFor(request);

    await controller.updateCurrent(context, request, response);
  });

  router.post("/current/sso/test", async (request, response) => {
    const { controller } = await getAdminServices();
    const context = await contextFor(request);

    await controller.testCurrent(context, response);
  });

  return router;
}

let authServicesPromise: Promise<SsoAuthController> | undefined;

export interface SsoAuthRouterOptions {
  service?: SsoLoginService;
}

function getAuthController(options: SsoAuthRouterOptions = {}): Promise<SsoAuthController> {
  if (options.service) {
    return Promise.resolve(
      createSsoAuthController(options.service, {
        secureCookies: env.NODE_ENV === "production",
        cookieDomain: env.COOKIE_DOMAIN,
        webUrl: env.APP_URL,
      }),
    );
  }

  authServicesPromise ??= Promise.resolve(
    createSsoAuthController(createDefaultSsoLoginService(), {
      secureCookies: env.NODE_ENV === "production",
      cookieDomain: env.COOKIE_DOMAIN,
      webUrl: env.APP_URL,
    }),
  );

  return authServicesPromise;
}

const samlBodyParser = express.urlencoded({ extended: false, limit: "1mb" });

export function createSsoAuthRouter(options: SsoAuthRouterOptions = {}): ExpressRouter {
  const router = Router();

  router.get("/sso/:orgSlug", async (request, response) => {
    const controller = await getAuthController(options);

    await controller.publicStatus(request, response);
  });

  router.get("/sso/oidc/:orgSlug/start", async (request, response) => {
    const controller = await getAuthController(options);

    await controller.startOidc(request, response);
  });

  router.get("/sso/oidc/:orgSlug/callback", async (request, response) => {
    const controller = await getAuthController(options);

    await controller.callbackOidc(request, response);
  });

  router.get("/sso/saml/:orgSlug/start", async (request, response) => {
    const controller = await getAuthController(options);

    await controller.startSaml(request, response);
  });

  router.post("/sso/saml/:orgSlug/acs", samlBodyParser, async (request, response) => {
    const controller = await getAuthController(options);

    await controller.acs(request, response);
  });

  router.get("/sso/saml/:orgSlug/metadata", async (request, response) => {
    const controller = await getAuthController(options);

    await controller.metadata(request, response);
  });

  return router;
}
