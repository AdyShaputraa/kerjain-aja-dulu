import { createApp } from "./app.js";
import { env } from "./env.js";
import { createLogger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { initSentry } from "./lib/sentry.js";
import { createRealtimeServer } from "./modules/realtime/realtime.server.js";

import type { RealtimeServer } from "./modules/realtime/realtime.server.js";
import type { Server } from "node:http";

export async function startServer(): Promise<Server> {
  const logger = createLogger({ level: env.LOG_LEVEL });
  const corsOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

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
    corsOrigins,
  });
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "API listening");
  });

  let realtime: RealtimeServer | null = null;

  try {
    realtime = await createRealtimeServer(server, { logger, corsOrigins });
    logger.info({ path: "/socket.io" }, "Socket.IO gateway listening");
  } catch (error) {
    logger.error({ err: error }, "Failed to start the realtime gateway");
  }

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info({ signal }, "Shutting down API");

    void (async () => {
      try {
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
