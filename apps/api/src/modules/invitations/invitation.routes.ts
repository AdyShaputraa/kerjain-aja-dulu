import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { auditServiceRepository } from "../audit/audit.repository.js";
import { createAuditService } from "../audit/audit.service.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createInvitationController } from "./invitation.controller.js";
import { invitationServiceRepository } from "./invitation.repository.js";
import { createInvitationService } from "./invitation.service.js";

import type { Mailer } from "../../lib/mailer.js";
import type { TenantService } from "../tenancy/tenant.service.js";
import type { InvitationController } from "./invitation.controller.js";
import type { InvitationService } from "./invitation.service.js";
import type { Request, Router as ExpressRouter } from "express";
import type { Logger } from "pino";

export interface InvitationRouterOptions {
  service?: InvitationService;
  mailer?: Mailer;
  logger?: Logger;
  tenant?: TenantService;
}

export function createInvitationRouter(options: InvitationRouterOptions = {}): ExpressRouter {
  let servicesPromise:
    Promise<{ controller: InvitationController; tenant: TenantService }> | undefined;

  async function getServices() {
    if (options.service && options.tenant) {
      return {
        controller: createInvitationController(options.service, {
          resolveOptionalUserId: (request) =>
            options.tenant?.optionalAuthenticate(readBearerToken(request)) ?? Promise.resolve(null),
        }),
        tenant: options.tenant,
      };
    }

    servicesPromise ??= (async () => {
      const { env } = await import("../../env.js");
      const mailer = options.mailer ?? (await import("../../lib/mailer.js")).mailer;
      const tenant = await createDefaultTenantService();
      const service = createInvitationService({
        repository: invitationServiceRepository,
        mailer,
        audit: createAuditService({
          repository: auditServiceRepository,
          policy: createRbacPolicy({ logger: defaultLogger }),
          events: domainEvents,
        }),
        logger: options.logger ?? defaultLogger,
        appUrl: env.APP_URL,
      });
      const controller = createInvitationController(service, {
        resolveOptionalUserId: (request) => tenant.optionalAuthenticate(readBearerToken(request)),
      });

      return { controller, tenant };
    })();

    return servicesPromise;
  }

  async function contextFor(request: Request) {
    const { tenant } = await getServices();

    return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
  }

  const router = Router();

  router.get("/organizations/current/invitations", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, response);
  });

  router.post("/organizations/current/invitations", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.create(context, request, response);
  });

  router.delete("/organizations/current/invitations/:invitationId", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.revoke(context, request, response);
  });

  router.get("/invitations/:token", async (request, response) => {
    const { controller } = await getServices();

    await controller.getDetails(request, response);
  });

  router.post("/invitations/:token/accept", async (request, response) => {
    const { controller } = await getServices();

    await controller.accept(request, response);
  });

  return router;
}
