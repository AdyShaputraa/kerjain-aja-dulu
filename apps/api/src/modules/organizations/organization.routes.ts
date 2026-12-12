import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createOrganizationController } from "./organization.controller.js";
import { findOrganizationById, updateOrganization } from "./organization.repository.js";
import { createOrganizationService } from "./organization.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { OrganizationController } from "./organization.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: OrganizationController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const service = createOrganizationService({
      repository: {
        findById: findOrganizationById,
        update: updateOrganization,
      },
      logger: defaultLogger,
    });

    return {
      controller: createOrganizationController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createOrganizationRouter(): ExpressRouter {
  const router = Router();

  router.get("/current", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.getCurrent(context, response);
  });

  router.patch("/current", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.updateCurrent(context, request, response);
  });

  return router;
}
