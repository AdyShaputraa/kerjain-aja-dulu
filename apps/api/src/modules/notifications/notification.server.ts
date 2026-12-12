import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { createEmailQueue } from "../../lib/email-queue.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { mailer } from "../../lib/mailer.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";

import { createNotificationConsumer } from "./notification.consumer.js";
import { startNotificationScheduler } from "./notification.due-date.js";
import { notificationServiceRepository } from "./notification.repository.js";
import { createNotificationService } from "./notification.service.js";

import type { Logger } from "pino";

export interface NotificationServer {
  close(): Promise<void>;
}

export interface NotificationServerOptions {
  logger?: Logger;
}

export function createNotificationServer(
  options: NotificationServerOptions = {},
): NotificationServer {
  const logger = options.logger ?? defaultLogger;
  const policy = createRbacPolicy({ logger });
  const authorizer = createProjectAuthorizer({
    repository: projectRbacRepository,
    policy,
  });
  const email = createEmailQueue({
    redisUrl: env.REDIS_URL,
    mailer,
    logger,
  });
  const service = createNotificationService({
    repository: notificationServiceRepository,
    events: domainEvents,
    email,
  });
  const consumer = createNotificationConsumer({
    repository: notificationServiceRepository,
    service,
    authorizer,
    events: domainEvents,
    appUrl: env.APP_URL,
    logger,
  });
  const stopConsumer = consumer.start();
  const stopScheduler = startNotificationScheduler({
    repository: notificationServiceRepository,
    events: domainEvents,
    logger,
  });

  return {
    async close() {
      stopScheduler();
      stopConsumer();
      await email.close();
    },
  };
}
