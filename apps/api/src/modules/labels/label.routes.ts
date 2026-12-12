import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createLabelController } from "./label.controller.js";
import { labelServiceRepository } from "./label.repository.js";
import { createLabelService } from "./label.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { LabelController } from "./label.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: LabelController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createLabelService({
      repository: labelServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createLabelController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createLabelRouter(): ExpressRouter {
  const router = Router();

  router.get("/boards/:boardId/labels", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/boards/:boardId/labels", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/labels/:labelId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/labels/:labelId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.post("/cards/:cardId/labels/:labelId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.addToCard(context, request, response);
  });

  router.delete("/cards/:cardId/labels/:labelId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.removeFromCard(context, request, response);
  });

  return router;
}
