import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createAuditController } from "./audit.controller.js";
import { auditServiceRepository } from "./audit.repository.js";
import { createAuditService } from "./audit.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { AuditController } from "./audit.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: AuditController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const service = createAuditService({
      repository: auditServiceRepository,
      policy: createRbacPolicy({ logger: defaultLogger }),
      events: domainEvents,
    });

    return { controller: createAuditController(service), tenant };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createAuditRouter(): ExpressRouter {
  const router = Router();

  router.get("/audit-logs", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  return router;
}

export { getServices as getAuditServices };
