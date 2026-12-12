import { createAdapter } from "@socket.io/redis-adapter";
import { Redis } from "ioredis";

import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { redis } from "../../lib/redis.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createRealtimeGateway } from "./realtime.gateway.js";
import {
  createMemoryPresenceStore,
  createResilientPresenceStore,
  createRedisPresenceStore,
} from "./realtime.presence.js";
import { realtimeServiceRepository } from "./realtime.repository.js";
import { createRealtimeService } from "./realtime.service.js";

import type { RealtimeGateway } from "./realtime.gateway.js";
import type { Server as HttpServer } from "node:http";
import type { Logger } from "pino";

export interface RealtimeServer {
  gateway: RealtimeGateway;
  close(): Promise<void>;
}

export interface RealtimeServerOptions {
  logger?: Logger;
  corsOrigins?: string[];
}

function createAdapterClients(): { pubClient: Redis; subClient: Redis } {
  const pubClient = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  const subClient = pubClient.duplicate();

  pubClient.on("error", (error: Error) => {
    defaultLogger.warn({ err: error }, "Socket.IO adapter pub client error");
  });
  subClient.on("error", (error: Error) => {
    defaultLogger.warn({ err: error }, "Socket.IO adapter sub client error");
  });

  return { pubClient, subClient };
}

export async function createRealtimeServer(
  httpServer: HttpServer,
  options: RealtimeServerOptions = {},
): Promise<RealtimeServer> {
  const logger = options.logger ?? defaultLogger;
  const tenant = await createDefaultTenantService();
  const policy = createRbacPolicy({ logger });
  const presence = createResilientPresenceStore(
    createRedisPresenceStore(redis),
    createMemoryPresenceStore(),
    logger,
  );
  const service = createRealtimeService({
    repository: realtimeServiceRepository,
    authorizer: createProjectAuthorizer({ repository: projectRbacRepository, policy }),
    presence,
  });
  const { pubClient, subClient } = createAdapterClients();
  const gateway = createRealtimeGateway({
    httpServer,
    tenant,
    service,
    events: domainEvents,
    logger,
    adapter: createAdapter(pubClient, subClient),
    ...(options.corsOrigins ? { corsOrigins: options.corsOrigins } : {}),
  });

  return {
    gateway,

    async close() {
      await gateway.close();

      await Promise.allSettled([pubClient.quit(), subClient.quit()]);
    },
  };
}
