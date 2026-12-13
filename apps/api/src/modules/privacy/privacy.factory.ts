import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { createJobQueue, type JobQueue } from "../../lib/job-queue.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createSecretBox } from "../../lib/secret-box.js";
import { objectStorage } from "../../lib/storage.js";
import { auditServiceRepository } from "../audit/audit.repository.js";
import { createAuditService } from "../audit/audit.service.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { privacyServiceRepository } from "./privacy.repository.js";
import { createPrivacyService } from "./privacy.service.js";

import type { AuditWriter } from "../audit/audit.service.js";
import type { TenantService } from "../tenancy/tenant.service.js";
import type { PrivacyService } from "./privacy.service.js";

export type PrivacyJob =
  { type: "export"; exportId: string } | { type: "cleanup" } | { type: "deletions" };

export interface PrivacyServices {
  service: PrivacyService;
  tenant: TenantService;
  audit: AuditWriter;
  queue: JobQueue<PrivacyJob>;
}

let servicesPromise: Promise<PrivacyServices> | undefined;

export async function getPrivacyServices(): Promise<PrivacyServices> {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const audit = createAuditService({
      repository: auditServiceRepository,
      policy,
      events: domainEvents,
    });
    const holder: { current?: PrivacyService } = {};
    const queue = createJobQueue<PrivacyJob>({
      redisUrl: env.REDIS_URL,
      name: "privacy-jobs",
      logger: defaultLogger,
      attempts: 3,
      handler: async (job) => {
        if (!holder.current) {
          return;
        }

        if (job.type === "export") {
          await holder.current.processExport(job.exportId);

          return;
        }

        if (job.type === "cleanup") {
          await holder.current.cleanup();

          return;
        }

        await holder.current.processDueDeletions();
      },
    });

    holder.current = createPrivacyService({
      repository: privacyServiceRepository,
      storage: objectStorage,
      policy,
      secretBox: createSecretBox(
        env.TWO_FACTOR_ENCRYPTION_KEY ?? `${env.JWT_REFRESH_SECRET}:privacy`,
      ),
      queue: {
        enqueue: (exportId) =>
          queue.enqueue({ type: "export", exportId }, { jobId: `export-${exportId}` }),
      },
      events: domainEvents,
      audit,
      logger: defaultLogger,
    });

    return { service: holder.current, tenant, audit, queue };
  })();

  return servicesPromise;
}
