import { createApp } from "./app.js";
import { env } from "./env.js";

import type { Server } from "node:http";

export function startServer(): Server {
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    console.log(`${signal} received, shutting down API`);

    server.close((error) => {
      if (error) {
        console.error("Failed to close HTTP server", error);
        process.exit(1);
      }

      process.exit(0);
    });
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  return server;
}
