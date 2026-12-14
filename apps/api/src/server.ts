import { createApp } from "./app.js";
import { env } from "./env.js";
import { createLogger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { assessProductionReadiness } from "./lib/production-readiness.js";
import { initSentry } from "./lib/sentry.js";
import { createAutomationServer } from "./modules/automation/automation.server.js";
import { createNotificationServer } from "./modules/notifications/notification.server.js";
import { createPrivacyServer } from "./modules/privacy/privacy.server.js";
import { createRealtimeServer } from "./modules/realtime/realtime.server.js";
import { startReportsScheduler } from "./modules/reports/reports.scheduler.js";

import type { AutomationServer } from "./modules/automation/automation.server.js";
import type { NotificationServer } from "./modules/notifications/notification.server.js";
import type { PrivacyServer } from "./modules/privacy/privacy.server.js";
import type { RealtimeServer } from "./modules/realtime/realtime.server.js";
import type { ReportsScheduler } from "./modules/reports/reports.scheduler.js";
import type { Server } from "node:http";

export async function startServer(): Promise<Server> {
  const logger = createLogger({ level: env.LOG_LEVEL });
  const corsOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (env.NODE_ENV === "production") {
    const assessment = assessProductionReadiness(env);

    for (const warning of assessment.warnings) {
      logger.warn({ check: warning.key }, warning.message);
    }

    if (!assessment.ready) {
      throw new Error(
        `Production configuration is not ready:\n${assessment.errors
          .map((issue) => `- ${issue.key}: ${issue.message}`)
          .join("\n")}`,
      );
    }
  }

  initSentry(
    {
      dsn: env.SENTRY_DSN,
      environment: env.NODE_ENV,
      release: env.SENTRY_RELEASE,
      tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    },
    logger,
  );

  const app = createApp({
    logger,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    corsOrigins,
  });
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "API listening");
  });

  let realtime: RealtimeServer | null = null;
  let notifications: NotificationServer | null = null;
  let automation: AutomationServer | null = null;
  let privacy: PrivacyServer | null = null;
  let reports: ReportsScheduler | null = null;

  try {
    realtime = await createRealtimeServer(server, { logger, corsOrigins });
    logger.info({ path: "/socket.io" }, "Socket.IO gateway listening");
  } catch (error) {
    logger.error({ err: error }, "Failed to start the realtime gateway");
  }

  try {
    notifications = createNotificationServer({ logger });
    logger.info({ queue: "email-notifications" }, "Notification worker listening");
  } catch (error) {
    logger.error({ err: error }, "Failed to start the notification worker");
  }

  try {
    automation = createAutomationServer({ logger });
    logger.info({ queue: "automation-runs" }, "Automation worker listening");
  } catch (error) {
    logger.error({ err: error }, "Failed to start the automation worker");
  }

  try {
    privacy = await createPrivacyServer({ logger });
  } catch (error) {
    logger.error({ err: error }, "Failed to start the privacy jobs");
  }

  try {
    reports = await startReportsScheduler({ logger });
  } catch (error) {
    logger.error({ err: error }, "Failed to start the report snapshot scheduler");
  }

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info({ signal }, "Shutting down API");

    void (async () => {
      try {
        if (notifications) {
          await notifications.close();
        }

        if (automation) {
          await automation.close();
        }

        if (privacy) {
          await privacy.close();
        }

        if (reports) {
          await reports.close();
        }

        if (realtime) {
          await realtime.close();
        } else {
          await new Promise<void>((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          });
        }

        await prisma.$disconnect();
        process.exit(0);
      } catch (error) {
        logger.error({ err: error }, "Failed to shut down the API");
        process.exit(1);
      }
    })();
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  return server;
}
