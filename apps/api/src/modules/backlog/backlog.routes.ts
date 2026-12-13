import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createBacklogController } from "./backlog.controller.js";
import { backlogServiceRepository } from "./backlog.repository.js";
import { createBacklogService } from "./backlog.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { BacklogController } from "./backlog.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: BacklogController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createBacklogService({
      repository: backlogServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createBacklogController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createBacklogRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/backlog", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/cards/:cardId/sprint", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.assignToSprint(context, request, response);
  });

  router.post("/cards/:cardId/backlog", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.moveToBacklog(context, request, response);
  });

  router.post("/cards/:cardId/backlog/move", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.reorder(context, request, response);
  });

  return router;
}
