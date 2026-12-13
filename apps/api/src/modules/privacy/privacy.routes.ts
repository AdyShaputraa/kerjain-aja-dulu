import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";

import { createPrivacyController } from "./privacy.controller.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { PrivacyController } from "./privacy.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let controllerPromise:
  Promise<{ controller: PrivacyController; tenant: TenantService }> | undefined;

async function getServices() {
  controllerPromise ??= (async () => {
    const { getPrivacyServices } = await import("./privacy.factory.js");
    const { service, tenant } = await getPrivacyServices();

    return { controller: createPrivacyController(service), tenant };
  })();

  return controllerPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createPrivacyRouter(): ExpressRouter {
  const router = Router();

  router.get("/privacy/exports", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.listExports(context, response);
  });

  router.post("/privacy/exports", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.requestExport(context, response);
  });

  router.get("/privacy/exports/:exportId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.getExport(context, request, response);
  });

  router.get("/privacy/exports/:exportId/download", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.downloadExport(context, request, response);
  });

  router.get("/privacy/account-deletion", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.getDeletion(context, response);
  });

  router.post("/privacy/account-deletion", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.requestDeletion(context, request, response);
  });

  router.delete("/privacy/account-deletion", async (request, response) => {
    const { controller, tenant } = await getServices();
    const userId = await tenant.authenticate(readBearerToken(request));

    await controller.cancelDeletionForUser(userId, response);
  });

  router.post("/privacy/account-deletion/cancel", async (request, response) => {
    const { controller } = await getServices();

    await controller.cancelDeletionWithCredentials(request, response);
  });

  router.get("/organizations/current/retention", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.getRetention(context, response);
  });

  router.patch("/organizations/current/retention", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.updateRetention(context, request, response);
  });

  return router;
}
