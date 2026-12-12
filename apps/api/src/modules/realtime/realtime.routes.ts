import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createRealtimeController } from "./realtime.controller.js";
import {
  createMemoryPresenceStore,
  createResilientPresenceStore,
  createRedisPresenceStore,
} from "./realtime.presence.js";
import { realtimeServiceRepository } from "./realtime.repository.js";
import { createRealtimeService } from "./realtime.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { RealtimeController } from "./realtime.controller.js";
import type { PresenceStore } from "./realtime.presence.js";
import type { Request, Router as ExpressRouter } from "express";

let sharedPresence: PresenceStore | undefined;

async function getPresence(): Promise<PresenceStore> {
  sharedPresence ??= createResilientPresenceStore(
    createRedisPresenceStore((await import("../../lib/redis.js")).redis),
    createMemoryPresenceStore(),
    defaultLogger,
  );

  return sharedPresence;
}

let servicesPromise: Promise<{ controller: RealtimeController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createRealtimeService({
      repository: realtimeServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
      presence: await getPresence(),
    });

    return {
      controller: createRealtimeController(service),
      tenant,
    };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createRealtimeRouter(): ExpressRouter {
  const router = Router();

  router.get("/boards/:boardId/presence", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.presence(context, request, response);
  });

  return router;
}
