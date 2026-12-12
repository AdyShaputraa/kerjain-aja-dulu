import type { Redis } from "ioredis";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string): Promise<RateLimitDecision>;
}

export interface RedisRateLimiterOptions {
  client: Redis;
  limit: number;
  windowSeconds: number;
  prefix: string;
}

const CONSUME_SCRIPT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
return {current, ttl}
`;

export function createRedisRateLimiter(options: RedisRateLimiterOptions): RateLimiter {
  const { client, limit, windowSeconds, prefix } = options;

  return {
    async consume(key: string): Promise<RateLimitDecision> {
      const result = (await client.eval(
        CONSUME_SCRIPT,
        1,
        `${prefix}:${key}`,
        String(windowSeconds),
      )) as [number, number];
      const count = Number(result[0]);
      const ttl = Number(result[1]);
      const retryAfterSeconds = ttl > 0 ? ttl : windowSeconds;

      return {
        allowed: count <= limit,
        remaining: Math.max(limit - count, 0),
        retryAfterSeconds,
      };
    },
  };
}

export interface MemoryRateLimiterOptions {
  limit: number;
  windowSeconds: number;
  now?: () => number;
}

export function createMemoryRateLimiter(options: MemoryRateLimiterOptions): RateLimiter {
  const now = options.now ?? Date.now;
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    async consume(key: string): Promise<RateLimitDecision> {
      const currentTime = now();
      const existing = windows.get(key);

      if (!existing || existing.resetAt <= currentTime) {
        const resetAt = currentTime + options.windowSeconds * 1000;

        windows.set(key, { count: 1, resetAt });

        return {
          allowed: true,
          remaining: options.limit - 1,
          retryAfterSeconds: options.windowSeconds,
        };
      }

      existing.count += 1;

      return {
        allowed: existing.count <= options.limit,
        remaining: Math.max(options.limit - existing.count, 0),
        retryAfterSeconds: Math.max(Math.ceil((existing.resetAt - currentTime) / 1000), 1),
      };
    },
  };
}
