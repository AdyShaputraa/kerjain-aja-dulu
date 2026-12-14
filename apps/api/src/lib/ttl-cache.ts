import type { JsonCache } from "./cache.js";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface TtlCache<T> {
  get(key: string): T | null;
  set(key: string, value: T, ttlSeconds: number): void;
  delete(key: string): void;
  clear(): void;
}

export function createTtlCache<T>(
  options: { maxEntries?: number; now?: () => number } = {},
): TtlCache<T> {
  const maxEntries = options.maxEntries ?? 500;
  const now = options.now ?? Date.now;
  const entries = new Map<string, CacheEntry<T>>();

  function prune(): void {
    const current = now();

    for (const [key, entry] of entries) {
      if (entry.expiresAt <= current) {
        entries.delete(key);
      }
    }

    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;

      if (oldest === undefined) {
        break;
      }

      entries.delete(oldest);
    }
  }

  return {
    get(key) {
      const entry = entries.get(key);

      if (!entry) {
        return null;
      }

      if (entry.expiresAt <= now()) {
        entries.delete(key);

        return null;
      }

      // Refresh recency so the bounded cache evicts the least recently used key.
      entries.delete(key);
      entries.set(key, entry);

      return entry.value;
    },

    set(key, value, ttlSeconds) {
      if (ttlSeconds <= 0) {
        return;
      }

      entries.set(key, { value, expiresAt: now() + ttlSeconds * 1000 });
      prune();
    },

    delete(key) {
      entries.delete(key);
    },

    clear() {
      entries.clear();
    },
  };
}

export function createMemoryJsonCache(): JsonCache {
  const cache = createTtlCache<unknown>();

  return {
    async get<T>(key: string): Promise<T | null> {
      return cache.get(key) as T | null;
    },

    async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
      cache.set(key, value, ttlSeconds);
    },
  };
}
