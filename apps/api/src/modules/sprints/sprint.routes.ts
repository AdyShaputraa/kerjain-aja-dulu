import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createSprintController } from "./sprint.controller.js";
import { sprintServiceRepository } from "./sprint.repository.js";
import { createSprintService } from "./sprint.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { SprintController } from "./sprint.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: SprintController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createSprintService({
      repository: sprintServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createSprintController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createSprintRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/sprints", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/projects/:projectId/sprints", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/sprints/:sprintId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/sprints/:sprintId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.post("/sprints/:sprintId/start", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.start(context, request, response);
  });

  router.post("/sprints/:sprintId/complete", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.complete(context, request, response);
  });

  router.get("/sprints/:sprintId/board", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.board(context, request, response);
  });

  return router;
}
