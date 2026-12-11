import { Redis } from "ioredis";

import { env } from "../env.js";

const globalForRedis = globalThis as unknown as {
  redis?: Redis;
};

export const redis =
  globalForRedis.redis ??
  new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  });

if (env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}
