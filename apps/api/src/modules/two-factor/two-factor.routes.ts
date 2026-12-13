import { Router } from "express";

import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createSecretBox } from "../../lib/secret-box.js";
import { auditServiceRepository } from "../audit/audit.repository.js";
import { createAuditService } from "../audit/audit.service.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createTwoFactorController } from "./two-factor.controller.js";
import { twoFactorServiceRepository } from "./two-factor.repository.js";
import { createTwoFactorService } from "./two-factor.service.js";

import type { AuditWriter } from "../audit/audit.service.js";
import type { TenantService } from "../tenancy/tenant.service.js";
import type { TwoFactorController } from "./two-factor.controller.js";
import type { TwoFactorService } from "./two-factor.service.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  | Promise<{
      service: TwoFactorService;
      controller: TwoFactorController;
      tenant: TenantService;
      audit: AuditWriter;
    }>
  | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const audit = createAuditService({
      repository: auditServiceRepository,
      policy,
      events: domainEvents,
    });
    const service = createTwoFactorService({
      repository: twoFactorServiceRepository,
      secretBox: createSecretBox(env.TWO_FACTOR_ENCRYPTION_KEY ?? `${env.JWT_REFRESH_SECRET}:totp`),
      events: domainEvents,
      audit,
      logger: defaultLogger,
    });

    return { service, controller: createTwoFactorController(service), tenant, audit };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createTwoFactorRouter(): ExpressRouter {
  const router = Router();

  router.get("/2fa/status", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.status(context, response);
  });

  router.post("/2fa/enroll", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.enroll(context, response);
  });

  router.post("/2fa/verify", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.verify(context, request, response);
  });

  router.post("/2fa/disable", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.disable(context, request, response);
  });

  router.post("/2fa/recovery-codes/regenerate", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.regenerate(context, request, response);
  });

  return router;
}

export { getServices as getTwoFactorServices };
