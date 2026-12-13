import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { auditServiceRepository } from "../audit/audit.repository.js";
import { createAuditService } from "../audit/audit.service.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createAutomationController } from "./automation.controller.js";
import { automationServiceRepository } from "./automation.repository.js";
import { createAutomationService } from "./automation.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { AutomationController } from "./automation.controller.js";
import type { AutomationService } from "./automation.service.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  | Promise<{ controller: AutomationController; service: AutomationService; tenant: TenantService }>
  | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createAutomationService({
      repository: automationServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      audit: createAuditService({
        repository: auditServiceRepository,
        policy,
        events: domainEvents,
      }),
    });

    return { service, controller: createAutomationController(service), tenant };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createAutomationRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/automation-rules", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.post("/projects/:projectId/automation-rules", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.patch("/automation-rules/:ruleId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.update(context, request, response);
  });

  router.delete("/automation-rules/:ruleId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  router.get("/automation-rules/:ruleId/runs", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.runs(context, request, response);
  });

  return router;
}

export { getServices as getAutomationServices };
