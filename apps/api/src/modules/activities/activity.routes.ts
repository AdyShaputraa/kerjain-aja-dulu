import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createActivityController } from "./activity.controller.js";
import { activityServiceRepository } from "./activity.repository.js";
import { createActivityService } from "./activity.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ActivityController } from "./activity.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: ActivityController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createActivityService({
      repository: activityServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
    });

    return {
      controller: createActivityController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createActivityRouter(): ExpressRouter {
  const router = Router();

  router.get("/cards/:cardId/activities", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.listForCard(context, request, response);
  });

  router.get("/boards/:boardId/activities", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.listForBoard(context, request, response);
  });

  router.get("/sprints/:sprintId/activities", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.listForSprint(context, request, response);
  });

  return router;
}
