import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createCardController } from "./card.controller.js";
import { cardServiceRepository } from "./card.repository.js";
import { createCardService } from "./card.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { CardController } from "./card.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: CardController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createCardService({
      repository: cardServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createCardController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createCardRouter(): ExpressRouter {
  const router = Router();

  router.get("/lists/:listId/cards", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/lists/:listId/cards", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.get("/cards/:cardId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.detail(context, request, response);
  });

  router.patch("/cards/:cardId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.put("/cards/:cardId/assignees", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.setAssignees(context, request, response);
  });

  router.post("/cards/:cardId/assignees/:userId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.addAssignee(context, request, response);
  });

  router.delete("/cards/:cardId/assignees/:userId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.removeAssignee(context, request, response);
  });

  router.post("/cards/:cardId/move", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.move(context, request, response);
  });

  router.delete("/cards/:cardId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  return router;
}
