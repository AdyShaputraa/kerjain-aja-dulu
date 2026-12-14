import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";

import { recordQueueFailure, registerQueueMetrics } from "./metrics.js";
import { captureException } from "./sentry.js";

import type { Logger } from "pino";

export interface JobQueueOptions<T> {
  redisUrl: string;
  name: string;
  logger?: Pick<Logger, "info" | "warn" | "error">;
  attempts?: number;
  backoffMs?: number;
  concurrency?: number;
  handler?: (data: T, jobId: string | undefined) => Promise<unknown>;
}

export interface JobQueue<T> {
  enqueue(data: T, options?: { jobId?: string }): Promise<boolean>;
  schedule(input: { id: string; pattern?: string; everyMs?: number; data: T }): Promise<boolean>;
  close(): Promise<void>;
}

export function createJobQueue<T>(options: JobQueueOptions<T>): JobQueue<T> {
  const attempts = options.attempts ?? 4;
  const backoffMs = options.backoffMs ?? 5_000;
  const logger = options.logger;
  const queueConnection = new Redis(options.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  const workerConnection = options.handler ? queueConnection.duplicate() : null;

  queueConnection.on("error", (error: Error) => {
    logger?.warn(
      { event: "job_queue.redis_error", queue: options.name, err: error },
      "Queue Redis error",
    );
  });
  workerConnection?.on("error", (error: Error) => {
    logger?.warn(
      { event: "job_queue.worker_redis_error", queue: options.name, err: error },
      "Worker Redis error",
    );
  });

  const queue = new Queue<T, unknown, string>(options.name, {
    connection: queueConnection,
    defaultJobOptions: {
      attempts,
      backoff: { type: "exponential", delay: backoffMs },
      removeOnComplete: { count: 1_000 },
      removeOnFail: { count: 5_000 },
    },
  });
  const worker =
    options.handler && workerConnection
      ? new Worker<T, unknown, string>(
          options.name,
          async (job) => options.handler?.(job.data, job.id),
          { connection: workerConnection, concurrency: options.concurrency ?? 5 },
        )
      : null;

  worker?.on("failed", (job, error) => {
    recordQueueFailure(options.name);
    captureException(error, undefined, {
      queue: options.name,
      ...(job?.id ? { jobId: job.id } : {}),
    });

    logger?.error(
      {
        event: "job_queue.failed",
        queue: options.name,
        jobId: job?.id,
        attemptsMade: job?.attemptsMade,
        err: { name: error.name, message: error.message },
      },
      "Background job failed",
    );
  });
  worker?.on("error", (error) => {
    logger?.error(
      { event: "job_queue.worker_error", queue: options.name, err: error },
      "Background worker error",
    );
  });

  registerQueueMetrics(options.name, queue);

  return {
    async enqueue(data, enqueueOptions = {}) {
      try {
        await queue.add(
          "run" as never,
          data as never,
          enqueueOptions.jobId ? { jobId: enqueueOptions.jobId } : {},
        );

        return true;
      } catch (error) {
        logger?.warn(
          {
            event: "job_queue.enqueue_failed",
            queue: options.name,
            err: { name: (error as Error).name, message: (error as Error).message },
          },
          "Could not enqueue a background job",
        );

        return false;
      }
    },

    async schedule(input) {
      try {
        await queue.upsertJobScheduler(
          input.id as never,
          input.pattern ? { pattern: input.pattern } : { every: input.everyMs ?? 86_400_000 },
          { name: "run" as never, data: input.data as never },
        );

        return true;
      } catch (error) {
        logger?.warn(
          {
            event: "job_queue.schedule_failed",
            queue: options.name,
            err: { name: (error as Error).name, message: (error as Error).message },
          },
          "Could not schedule a repeatable job",
        );

        return false;
      }
    },

    async close() {
      await Promise.allSettled([worker?.close(), queue.close()]);
      await Promise.allSettled([
        queueConnection.quit(),
        ...(workerConnection ? [workerConnection.quit()] : []),
      ]);
    },
  };
}
