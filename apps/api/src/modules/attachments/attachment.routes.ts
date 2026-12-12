import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { objectStorage } from "../../lib/storage.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createAttachmentController } from "./attachment.controller.js";
import { attachmentServiceRepository } from "./attachment.repository.js";
import { createAttachmentService } from "./attachment.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { AttachmentController } from "./attachment.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: AttachmentController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createAttachmentService({
      repository: attachmentServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      storage: objectStorage,
      events: domainEvents,
    });

    return {
      controller: createAttachmentController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createAttachmentRouter(): ExpressRouter {
  const router = Router();

  router.get("/cards/:cardId/attachments", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/cards/:cardId/attachments/presign", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.presign(context, request, response);
  });

  router.post("/cards/:cardId/attachments/complete", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.complete(context, request, response);
  });

  router.get("/attachments/:attachmentId/download", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.download(context, request, response);
  });

  router.delete("/attachments/:attachmentId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  return router;
}
