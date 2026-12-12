import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createSearchController } from "./search.controller.js";
import { searchRepository } from "./search.repository.js";
import { createSearchService } from "./search.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { SearchController } from "./search.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: SearchController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const service = createSearchService({ repository: searchRepository });

    return { controller: createSearchController(service), tenant };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createSearchRouter(): ExpressRouter {
  const router = Router();

  router.get("/search", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.search(context.tenant, request, response);
  });

  return router;
}
