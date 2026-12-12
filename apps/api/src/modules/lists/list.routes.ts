import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createListController } from "./list.controller.js";
import { listServiceRepository } from "./list.repository.js";
import { createListService } from "./list.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ListController } from "./list.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: ListController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createListService({
      repository: listServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createListController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createListRouter(): ExpressRouter {
  const router = Router();

  router.get("/boards/:boardId/lists", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/boards/:boardId/lists", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/lists/:listId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.post("/lists/:listId/move", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.move(context, request, response);
  });

  router.delete("/lists/:listId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.archive(context, request, response);
  });

  return router;
}
