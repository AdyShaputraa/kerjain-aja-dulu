import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createChecklistController } from "./checklist.controller.js";
import { checklistServiceRepository } from "./checklist.repository.js";
import { createChecklistService } from "./checklist.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ChecklistController } from "./checklist.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: ChecklistController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createChecklistService({
      repository: checklistServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
    });

    return {
      controller: createChecklistController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createChecklistRouter(): ExpressRouter {
  const router = Router();

  router.get("/cards/:cardId/checklist-items", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/cards/:cardId/checklist-items", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/checklist-items/:itemId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/checklist-items/:itemId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.post("/checklist-items/:itemId/move", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.move(context, request, response);
  });

  return router;
}
