import { Redis } from "ioredis";

import { env } from "../env.js";

import { logger } from "./logger.js";

const globalForRedis = globalThis as unknown as {
  redis?: Redis;
};

export const redis =
  globalForRedis.redis ??
  new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });

redis.on("error", (error: Error) => {
  logger.error({ err: error }, "Redis connection error");
});

if (env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}
