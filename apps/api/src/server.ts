import { createApp } from "./app.js";
import { env } from "./env.js";
import { createLogger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { initSentry } from "./lib/sentry.js";

import type { Server } from "node:http";

export function startServer(): Server {
  const logger = createLogger({ level: env.LOG_LEVEL });

  initSentry(
    {
      dsn: env.SENTRY_DSN,
      environment: env.NODE_ENV,
      release: env.SENTRY_RELEASE,
    },
    logger,
  );

  const app = createApp({
    logger,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    corsOrigins: env.CORS_ORIGIN.split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  });
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "API listening");
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info({ signal }, "Shutting down API");

    server.close(async (error) => {
      if (error) {
        logger.error({ err: error }, "Failed to close HTTP server");
        process.exit(1);
      }

      try {
        await prisma.$disconnect();
        process.exit(0);
      } catch (disconnectError) {
        logger.error({ err: disconnectError }, "Failed to disconnect Prisma");
        process.exit(1);
      }
    });
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  return server;
}
