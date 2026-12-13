import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { createJobQueue } from "../../lib/job-queue.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";

import { automationServiceRepository } from "./automation.repository.js";
import { createAutomationService } from "./automation.service.js";

import type { AutomationJob } from "./automation.service.js";
import type { Logger } from "pino";

export interface AutomationServer {
  close(): Promise<void>;
}

/**
 * Listens for card.moved events, evaluates enabled rules, and hands execution
 * to a BullMQ worker. Actions write directly to the database and never publish
 * another card.moved event, which prevents automation loops.
 */
export function createAutomationServer(
  options: { logger?: Logger; redisUrl?: string } = {},
): AutomationServer {
  const logger = options.logger ?? defaultLogger;
  const policy = createRbacPolicy({ logger });
  const holder: { current?: ReturnType<typeof createAutomationService> } = {};
  const queue = createJobQueue<AutomationJob>({
    redisUrl: options.redisUrl ?? env.REDIS_URL,
    name: "automation-runs",
    logger,
    handler: async (job) => holder.current?.executeRun(job) ?? null,
  });
  holder.current = createAutomationService({
    repository: automationServiceRepository,
    authorizer: createProjectAuthorizer({ repository: projectRbacRepository, policy }),
    events: domainEvents,
    queue: {
      enqueue: (job, jobId) => queue.enqueue(job, { jobId }),
    },
    logger,
  });
  const initializedService = holder.current;
  const unsubscribe = domainEvents.subscribe("card.moved", async (event) => {
    await initializedService.evaluateCardMoved(event);
  });

  return {
    async close() {
      unsubscribe();
      await queue.close();
    },
  };
}
