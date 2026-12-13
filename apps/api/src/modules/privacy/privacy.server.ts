import { logger as defaultLogger } from "../../lib/logger.js";

import { getPrivacyServices } from "./privacy.factory.js";

import type { Logger } from "pino";

export interface PrivacyServer {
  close(): Promise<void>;
}

/**
 * Runs personal data exports and the scheduled retention/account deletion
 * jobs. One repeatable job per concern keeps each run observable.
 */
export async function createPrivacyServer(
  options: { logger?: Logger } = {},
): Promise<PrivacyServer> {
  const logger = options.logger ?? defaultLogger;
  const { queue } = await getPrivacyServices();

  await queue.schedule({ id: "privacy-cleanup", pattern: "15 3 * * *", data: { type: "cleanup" } });
  await queue.schedule({
    id: "privacy-account-deletions",
    pattern: "45 3 * * *",
    data: { type: "deletions" },
  });

  logger.info({ event: "privacy.server_started" }, "Privacy background jobs listening");

  return {
    async close() {
      await queue.close();
    },
  };
}

export { getPrivacyServices };
