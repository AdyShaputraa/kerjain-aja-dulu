import "dotenv/config";

import { createLogger } from "./lib/logger.js";
import { startServer } from "./server.js";

startServer().catch((error: unknown) => {
  createLogger().error({ err: error }, "Failed to start the API");
  process.exit(1);
});
