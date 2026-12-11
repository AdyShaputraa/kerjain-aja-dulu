import { prisma } from "../../lib/prisma.js";
import { redis } from "../../lib/redis.js";

const DEPENDENCY_TIMEOUT_MS = 2000;

async function withTimeout<T>(operation: Promise<T>, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} check timed out`));
    }, DEPENDENCY_TIMEOUT_MS);
  });

  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function checkDatabase(): Promise<void> {
  await withTimeout(prisma.$queryRaw`SELECT 1`, "database");
}

export async function checkRedis(): Promise<void> {
  await withTimeout(redis.ping(), "redis");
}
