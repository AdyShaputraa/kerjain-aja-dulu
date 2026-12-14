import { Router } from "express";

import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createMemoryJsonCache } from "../../lib/ttl-cache.js";
import { auditServiceRepository } from "../audit/audit.repository.js";
import { createAuditService } from "../audit/audit.service.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createProjectController } from "./project.controller.js";
import { projectServiceRepository } from "./project.repository.js";
import { createProjectService } from "./project.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ProjectController } from "./project.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: ProjectController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createProjectService({
      repository: projectServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
      audit: createAuditService({
        repository: auditServiceRepository,
        policy,
        events: domainEvents,
      }),
      cache: createMemoryJsonCache(),
      cacheTtlSeconds: env.READ_CACHE_SECONDS ?? 0,
    });

    return {
      controller: createProjectController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createProjectRouter(): ExpressRouter {
  const router = Router();

  router.get("/", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.get("/:projectId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.get(context, request, response);
  });

  router.patch("/:projectId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/:projectId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.post("/:projectId/archive", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.archive(context, request, response);
  });

  router.post("/:projectId/favorite", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.favorite(context, request, response);
  });

  return router;
}
