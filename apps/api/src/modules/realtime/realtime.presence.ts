import type { PresenceMember } from "../../lib/contracts/realtime.js";
import type { Redis } from "ioredis";
import type { Logger } from "pino";

export const PRESENCE_STALE_MS = 60_000;
export const PRESENCE_KEY_TTL_SECONDS = 300;

export interface PresenceStore {
  list(boardId: string): Promise<PresenceMember[]>;
  add(boardId: string, member: PresenceMember): Promise<PresenceMember[]>;
  remove(boardId: string, userId: string): Promise<PresenceMember[]>;
  heartbeat(boardId: string, userId: string): Promise<void>;
}

interface PresenceStoreOptions {
  now?: () => Date;
  staleMs?: number;
  ttlSeconds?: number;
}

function presenceKey(boardId: string): string {
  return `kad:realtime:presence:${boardId}`;
}

function isStale(member: PresenceMember, now: number, staleMs: number): boolean {
  const lastSeen = Date.parse(member.lastSeenAt);

  return Number.isNaN(lastSeen) || now - lastSeen > staleMs;
}

function sortMembers(members: PresenceMember[]): PresenceMember[] {
  return [...members].sort((left, right) => left.joinedAt.localeCompare(right.joinedAt));
}

function parseMember(value: string): PresenceMember | null {
  try {
    const parsed = JSON.parse(value) as Partial<PresenceMember>;

    if (
      typeof parsed.userId !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.joinedAt !== "string" ||
      typeof parsed.lastSeenAt !== "string"
    ) {
      return null;
    }

    return {
      userId: parsed.userId,
      name: typeof parsed.name === "string" ? parsed.name : null,
      email: parsed.email,
      joinedAt: parsed.joinedAt,
      lastSeenAt: parsed.lastSeenAt,
    };
  } catch {
    return null;
  }
}

export function createMemoryPresenceStore(options: PresenceStoreOptions = {}): PresenceStore {
  const now = options.now ?? (() => new Date());
  const staleMs = options.staleMs ?? PRESENCE_STALE_MS;
  const boards = new Map<string, Map<string, PresenceMember>>();

  function prune(boardId: string): Map<string, PresenceMember> {
    const members = boards.get(boardId) ?? new Map<string, PresenceMember>();
    const timestamp = now().getTime();

    for (const [userId, member] of members) {
      if (isStale(member, timestamp, staleMs)) {
        members.delete(userId);
      }
    }

    boards.set(boardId, members);

    return members;
  }

  return {
    async list(boardId) {
      return sortMembers([...prune(boardId).values()]);
    },

    async add(boardId, member) {
      const members = prune(boardId);

      members.set(member.userId, member);
      boards.set(boardId, members);

      return sortMembers([...members.values()]);
    },

    async remove(boardId, userId) {
      const members = prune(boardId);

      members.delete(userId);

      return sortMembers([...members.values()]);
    },

    async heartbeat(boardId, userId) {
      const members = prune(boardId);
      const member = members.get(userId);

      if (member) {
        members.set(userId, { ...member, lastSeenAt: now().toISOString() });
      }
    },
  };
}

export function createRedisPresenceStore(
  redis: Redis,
  options: PresenceStoreOptions = {},
): PresenceStore {
  const now = options.now ?? (() => new Date());
  const staleMs = options.staleMs ?? PRESENCE_STALE_MS;
  const ttlSeconds = options.ttlSeconds ?? PRESENCE_KEY_TTL_SECONDS;

  async function read(boardId: string): Promise<Map<string, PresenceMember>> {
    const entries = await redis.hgetall(presenceKey(boardId));
    const members = new Map<string, PresenceMember>();
    const timestamp = now().getTime();
    const staleFields: string[] = [];

    for (const [userId, value] of Object.entries(entries)) {
      const member = parseMember(value);

      if (member === null || isStale(member, timestamp, staleMs)) {
        staleFields.push(userId);
        continue;
      }

      members.set(userId, member);
    }

    if (staleFields.length > 0) {
      await redis.hdel(presenceKey(boardId), ...staleFields);
    }

    return members;
  }

  async function write(boardId: string, members: Map<string, PresenceMember>): Promise<void> {
    if (members.size === 0) {
      await redis.del(presenceKey(boardId));

      return;
    }

    await redis
      .multi()
      .hset(
        presenceKey(boardId),
        Object.fromEntries(
          [...members].map(([userId, member]) => [userId, JSON.stringify(member)]),
        ),
      )
      .expire(presenceKey(boardId), ttlSeconds)
      .exec();
  }

  return {
    async list(boardId) {
      return sortMembers([...(await read(boardId)).values()]);
    },

    async add(boardId, member) {
      const members = await read(boardId);

      members.set(member.userId, member);
      await write(boardId, members);

      return sortMembers([...members.values()]);
    },

    async remove(boardId, userId) {
      const members = await read(boardId);

      members.delete(userId);
      await write(boardId, members);

      return sortMembers([...members.values()]);
    },

    async heartbeat(boardId, userId) {
      const members = await read(boardId);
      const member = members.get(userId);

      if (!member) {
        return;
      }

      members.set(userId, { ...member, lastSeenAt: now().toISOString() });
      await write(boardId, members);
    },
  };
}

/**
 * Redis is the shared presence source, but a Redis outage must not take the
 * board offline. The fallback keeps presence working per instance while the
 * next successful call resumes the shared store.
 */
export function createResilientPresenceStore(
  primary: PresenceStore,
  fallback: PresenceStore,
  logger?: Pick<Logger, "warn">,
): PresenceStore {
  let degraded = false;

  async function attempt<T>(
    operation: () => Promise<T>,
    fallbackOperation: () => Promise<T>,
  ): Promise<T> {
    try {
      const result = await operation();

      if (degraded) {
        degraded = false;
        logger?.warn({ event: "realtime.presence.recovered" }, "Presence store recovered");
      }

      return result;
    } catch (error) {
      if (!degraded) {
        degraded = true;
        logger?.warn(
          { event: "realtime.presence.degraded", err: error },
          "Presence store unavailable, using in-memory fallback",
        );
      }

      return fallbackOperation();
    }
  }

  return {
    list: (boardId) =>
      attempt(
        () => primary.list(boardId),
        () => fallback.list(boardId),
      ),
    add: (boardId, member) =>
      attempt(
        () => primary.add(boardId, member),
        () => fallback.add(boardId, member),
      ),
    remove: (boardId, userId) =>
      attempt(
        () => primary.remove(boardId, userId),
        () => fallback.remove(boardId, userId),
      ),
    heartbeat: (boardId, userId) =>
      attempt(
        () => primary.heartbeat(boardId, userId),
        () => fallback.heartbeat(boardId, userId),
      ),
  };
}
