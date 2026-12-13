import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createCustomFieldController } from "./custom-field.controller.js";
import { customFieldServiceRepository } from "./custom-field.repository.js";
import { createCustomFieldService } from "./custom-field.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { CustomFieldController } from "./custom-field.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: CustomFieldController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createCustomFieldService({
      repository: customFieldServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createCustomFieldController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createCustomFieldRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/custom-fields", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/projects/:projectId/custom-fields", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/custom-fields/:fieldId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/custom-fields/:fieldId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.put("/cards/:cardId/custom-fields/:fieldId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.setValue(context, request, response);
  });

  router.delete("/cards/:cardId/custom-fields/:fieldId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.clearValue(context, request, response);
  });

  return router;
}
