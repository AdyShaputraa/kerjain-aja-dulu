import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createCommentController } from "./comment.controller.js";
import { commentServiceRepository } from "./comment.repository.js";
import { createCommentService } from "./comment.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { CommentController } from "./comment.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: CommentController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createCommentService({
      repository: commentServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      events: domainEvents,
    });

    return {
      controller: createCommentController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createCommentRouter(): ExpressRouter {
  const router = Router();

  router.get("/cards/:cardId/comments", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/cards/:cardId/comments", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/comments/:commentId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/comments/:commentId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  return router;
}
