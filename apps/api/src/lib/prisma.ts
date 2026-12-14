import { PrismaClient } from "@prisma/client";

import { env } from "../env.js";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function datasourceUrl(): string {
  const limit = env.DATABASE_CONNECTION_LIMIT;
  const poolTimeout = env.DATABASE_POOL_TIMEOUT;

  if (!limit && !poolTimeout) {
    return env.DATABASE_URL;
  }

  const url = new URL(env.DATABASE_URL);

  if (limit) {
    url.searchParams.set("connection_limit", String(limit));
  }

  if (poolTimeout) {
    url.searchParams.set("pool_timeout", String(poolTimeout));
  }

  return url.toString();
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: { url: datasourceUrl() },
    },
  });

if (process.env["NODE_ENV"] !== "production") {
  globalForPrisma.prisma = prisma;
}
