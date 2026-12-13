import { env } from "../../env.js";
import { createJobQueue } from "../../lib/job-queue.js";
import { logger as defaultLogger } from "../../lib/logger.js";

import { getReportsServices } from "./reports.routes.js";

import type { Logger } from "pino";

export interface ReportsScheduler {
  close(): Promise<void>;
}

/**
 * Registers a repeatable BullMQ snapshot job. Each active sprint is recorded
 * once per organisation-local day inside the handler.
 */
export async function startReportsScheduler(
  options: { logger?: Logger; redisUrl?: string } = {},
): Promise<ReportsScheduler> {
  const logger = options.logger ?? defaultLogger;
  const { service } = await getReportsServices();
  const queue = createJobQueue<Record<string, never>>({
    redisUrl: options.redisUrl ?? env.REDIS_URL,
    name: "report-snapshots",
    logger,
    attempts: 3,
    handler: async () => {
      const recorded = await service.recordDailySnapshots();

      logger.info({ event: "reports.snapshots_recorded", recorded }, "Sprint snapshots recorded");
    },
  });

  await queue.schedule({
    id: "hourly-sprint-snapshots",
    pattern: "5 * * * *",
    data: {},
  });

  return {
    async close() {
      await queue.close();
    },
  };
}
