import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createMembershipController } from "./membership.controller.js";
import { membershipServiceRepository } from "./membership.repository.js";
import { createMembershipService } from "./membership.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { MembershipController } from "./membership.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: MembershipController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const service = createMembershipService({
      repository: membershipServiceRepository,
      logger: defaultLogger,
    });

    return {
      controller: createMembershipController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createMembershipRouter(): ExpressRouter {
  const router = Router();

  router.get("/current/members", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, response);
  });

  router.patch("/current/members/:membershipId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.updateRole(context, request, response);
  });

  router.delete("/current/members/:membershipId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.remove(context, request, response);
  });

  return router;
}
