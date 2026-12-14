import { Router } from "express";

import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createMemoryJsonCache } from "../../lib/ttl-cache.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createBoardController } from "./board.controller.js";
import { boardServiceRepository } from "./board.repository.js";
import { createBoardService } from "./board.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { BoardController } from "./board.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: BoardController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createBoardService({
      repository: boardServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
      cache: createMemoryJsonCache(),
      cacheTtlSeconds: env.READ_CACHE_SECONDS ?? 0,
    });

    return {
      controller: createBoardController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createBoardRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/boards", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/projects/:projectId/boards", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.get("/boards/:boardId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.get(context, request, response);
  });

  router.get("/boards/:boardId/snapshot", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.snapshot(context, request, response);
  });

  router.patch("/boards/:boardId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/boards/:boardId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.post("/boards/:boardId/archive", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.archive(context, request, response);
  });

  router.post("/boards/:boardId/favorite", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.favorite(context, request, response);
  });

  return router;
}
