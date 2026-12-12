import "dotenv/config";

import { createLogger } from "../src/lib/logger.js";
import { runRealtimeSmoke } from "../src/modules/realtime/realtime.smoke.js";

const logger = createLogger();
const url = process.env["REALTIME_SMOKE_API_URL"] ?? "http://localhost:4000";
const token = process.env["REALTIME_SMOKE_TOKEN"];
const organizationId = process.env["REALTIME_SMOKE_ORGANIZATION_ID"];
const boardId = process.env["REALTIME_SMOKE_BOARD_ID"];
const connections = Number(process.env["REALTIME_SMOKE_CONNECTIONS"] ?? "100");

if (!token || !organizationId || !boardId) {
  logger.error(
    "Set REALTIME_SMOKE_TOKEN, REALTIME_SMOKE_ORGANIZATION_ID, and REALTIME_SMOKE_BOARD_ID. Optionally set REALTIME_SMOKE_API_URL and REALTIME_SMOKE_CONNECTIONS.",
  );
  process.exit(1);
}

runRealtimeSmoke({ url, token, organizationId, boardId, connections })
  .then((result) => {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

    if (result.failures.length > 0 || result.joined !== result.connections) {
      process.exit(1);
    }
  })
  .catch((error: unknown) => {
    logger.error({ err: error }, "Realtime smoke test failed");
    process.exit(1);
  });
