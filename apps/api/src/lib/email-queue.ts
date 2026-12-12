import { createHash } from "node:crypto";

import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";

import { renderNotificationEmail, type EmailLocale } from "./email-templates.js";

import type { NotificationTypeValue } from "./contracts/notifications.js";
import type { Mailer } from "./mailer.js";
import type { Logger } from "pino";

export const EMAIL_QUEUE_NAME = "email-notifications";
export const EMAIL_IDEMPOTENCY_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface NotificationEmailJob {
  to: string;
  template: NotificationTypeValue;
  locale: EmailLocale;
  idempotencyKey: string;
  variables: {
    actorName: string;
    cardTitle: string;
    boardName: string;
    url: string;
    dueDate?: string;
  };
}

export interface EmailQueueStats {
  completed: number;
  failed: number;
  active: number;
  waiting: number;
}

export interface EmailQueue {
  enqueue(job: NotificationEmailJob): Promise<boolean>;
  stats(): Promise<EmailQueueStats>;
  ready(): Promise<void>;
  close(): Promise<void>;
}

export interface EmailQueueOptions {
  redisUrl: string;
  mailer: Mailer;
  logger?: Pick<Logger, "info" | "warn" | "error">;
  queueName?: string;
  attempts?: number;
  backoffMs?: number;
  cleanOnClose?: boolean;
}

export function emailJobId(idempotencyKey: string): string {
  return createHash("sha256").update(idempotencyKey).digest("hex");
}

function idempotencyRedisKey(idempotencyKey: string): string {
  return `kad:email:idempotency:${emailJobId(idempotencyKey)}`;
}

/**
 * BullMQ email queue and worker. Duplicate jobs share the same BullMQ job id,
 * and a Redis marker prevents a completed message from being sent again after
 * a queue retry. Failures are retried with exponential backoff.
 */
export function createEmailQueue(options: EmailQueueOptions): EmailQueue {
  const queueName = options.queueName ?? EMAIL_QUEUE_NAME;
  const attempts = options.attempts ?? 4;
  const backoffMs = options.backoffMs ?? 5_000;
  const logger = options.logger;
  const queueConnection = new Redis(options.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  const workerConnection = queueConnection.duplicate();

  queueConnection.on("error", (error: Error) => {
    logger?.warn({ event: "email.queue_connection_error", err: error }, "Email queue Redis error");
  });
  workerConnection.on("error", (error: Error) => {
    logger?.warn(
      { event: "email.worker_connection_error", err: error },
      "Email worker Redis error",
    );
  });

  const queue = new Queue<NotificationEmailJob>(queueName, {
    connection: queueConnection,
    defaultJobOptions: {
      attempts,
      backoff: { type: "exponential", delay: backoffMs },
      removeOnComplete: { count: 1_000 },
      removeOnFail: { count: 5_000 },
    },
  });
  const worker = new Worker<NotificationEmailJob>(
    queueName,
    async (job) => {
      const marker = idempotencyRedisKey(job.data.idempotencyKey);

      if (await workerConnection.get(marker)) {
        logger?.info({ event: "email.duplicate", jobId: job.id }, "Skipped a duplicate email job");

        return { skipped: true };
      }

      const message = renderNotificationEmail({
        template: job.data.template,
        locale: job.data.locale,
        variables: job.data.variables,
      });

      await options.mailer.send({
        to: job.data.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

      await workerConnection.set(marker, "1", "EX", EMAIL_IDEMPOTENCY_TTL_SECONDS, "NX");
      logger?.info(
        { event: "email.sent", jobId: job.id, template: job.data.template },
        "Notification email sent",
      );

      return { sent: true };
    },
    {
      connection: workerConnection,
      concurrency: 5,
    },
  );

  worker.on("failed", (job, error) => {
    logger?.error(
      {
        event: "email.failed",
        jobId: job?.id,
        template: job?.data.template,
        attemptsMade: job?.attemptsMade,
        err: { name: error.name, message: error.message },
      },
      "Notification email failed",
    );
  });

  worker.on("error", (error) => {
    logger?.error(
      { event: "email.worker_error", err: { name: error.name, message: error.message } },
      "Email worker error",
    );
  });

  return {
    async enqueue(job) {
      try {
        await queue.add("send", job, { jobId: emailJobId(job.idempotencyKey) });

        return true;
      } catch (error) {
        logger?.warn(
          {
            event: "email.enqueue_failed",
            template: job.template,
            err: { name: (error as Error).name, message: (error as Error).message },
          },
          "Could not enqueue a notification email",
        );

        return false;
      }
    },

    async ready() {
      await Promise.all([queue.waitUntilReady(), worker.waitUntilReady()]);
    },

    async stats() {
      const counts = await queue.getJobCounts("completed", "failed", "active", "waiting");

      return {
        completed: counts["completed"] ?? 0,
        failed: counts["failed"] ?? 0,
        active: counts["active"] ?? 0,
        waiting: counts["waiting"] ?? 0,
      };
    },

    async close() {
      if (options.cleanOnClose) {
        await Promise.allSettled([queue.obliterate({ force: true })]);
      }

      await Promise.allSettled([worker.close(), queue.close()]);
      await Promise.allSettled([queueConnection.quit(), workerConnection.quit()]);
    },
  };
}
