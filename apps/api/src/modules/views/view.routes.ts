import { Router } from "express";

import { env } from "../../env.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createMemoryJsonCache } from "../../lib/ttl-cache.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createViewController } from "./view.controller.js";
import { viewServiceRepository } from "./view.repository.js";
import { createViewService } from "./view.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ViewController } from "./view.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: ViewController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createViewService({
      repository: viewServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      cache: createMemoryJsonCache(),
      cacheTtlSeconds: env.READ_CACHE_SECONDS ?? 0,
    });

    return {
      controller: createViewController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createViewRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/views/filters", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.filters(context, request, response);
  });

  router.get("/projects/:projectId/views/list", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.get("/projects/:projectId/views/calendar", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.calendar(context, request, response);
  });

  return router;
}
