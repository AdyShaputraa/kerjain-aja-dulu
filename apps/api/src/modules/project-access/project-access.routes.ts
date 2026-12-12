import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createRbacService } from "../rbac/rbac.service.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createProjectAccessController } from "./project-access.controller.js";
import { projectAccessRepository } from "./project-access.repository.js";
import { createProjectAccessService } from "./project-access.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ProjectAccessController } from "./project-access.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: ProjectAccessController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const rbac = createRbacService({
      repository: projectRbacRepository,
      policy,
      logger: defaultLogger,
    });
    const service = createProjectAccessService({
      repository: projectAccessRepository,
      rbac,
      policy,
    });

    return {
      controller: createProjectAccessController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createProjectAccessRouter(): ExpressRouter {
  const router = Router();

  router.get("/:projectId/access", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.put("/:projectId/access/:userId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.set(context, request, response);
  });

  router.delete("/:projectId/access/:userId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  return router;
}
