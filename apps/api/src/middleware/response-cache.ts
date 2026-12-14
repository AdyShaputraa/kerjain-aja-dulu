import { createHash } from "node:crypto";

import type { DomainEventBus, DomainEventName } from "../lib/domain-events.js";
import type { RequestHandler } from "express";

const MUTATION_EVENTS: DomainEventName[] = [
  "project.created",
  "project.updated",
  "project.archived",
  "project.deleted",
  "board.created",
  "board.updated",
  "board.archived",
  "board.deleted",
  "list.created",
  "list.updated",
  "list.moved",
  "list.archived",
  "card.created",
  "card.updated",
  "card.moved",
  "card.deleted",
  "card.assignee_added",
  "card.assignee_removed",
  "card.label_added",
  "card.label_removed",
  "card.subtask_created",
  "card.subtask_updated",
  "card.subtask_completed",
  "card.subtask_deleted",
  "card.sprint_changed",
  "card.backlog_reordered",
  "card.custom_field_changed",
];

export interface ResponseCacheOptions {
  ttlSeconds: number;
  maxEntries?: number;
  now?: () => number;
  isCacheable?: (method: string, path: string) => boolean;
  events?: DomainEventBus;
}

interface CachedResponse {
  body: string;
  contentType: string | undefined;
  cacheControl: string | undefined;
  etag: string | undefined;
  expiresAt: number;
}

const DEFAULT_CACHEABLE =
  /^\/api\/v1\/(projects|boards\/[^/]+\/snapshot|projects\/[^/]+\/views\/list)$/;

function defaultIsCacheable(method: string, path: string): boolean {
  return method === "GET" && DEFAULT_CACHEABLE.test(path);
}

/**
 * Caches authenticated GET responses in process memory for a few seconds. The
 * key includes a hash of the access token and organization header, so a cached
 * body can only be returned to the same credentials. This is deliberately a
 * short-lived hot-read cache; membership changes are visible after the TTL.
 */
export function createResponseCache(options: ResponseCacheOptions): RequestHandler {
  const ttlSeconds = options.ttlSeconds;
  const maxEntries = options.maxEntries ?? 100;
  const now = options.now ?? Date.now;
  const isCacheable = options.isCacheable ?? defaultIsCacheable;
  const entries = new Map<string, CachedResponse>();

  if (options.events && ttlSeconds > 0) {
    for (const name of MUTATION_EVENTS) {
      options.events.subscribe(name, () => {
        entries.clear();
      });
    }
  }

  function keyFor(authorization: string, organizationId: string, path: string): string {
    return createHash("sha256").update(`${authorization}|${organizationId}|${path}`).digest("hex");
  }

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

  function matchesEtag(header: string | undefined, etag: string | undefined): boolean {
    if (!header || !etag) {
      return false;
    }

    return header
      .split(",")
      .map((value) => value.trim())
      .some((value) => value === etag || value === `W/${etag}` || value === "*");
  }

  return (request, response, next) => {
    const path = request.originalUrl.split("?")[0] ?? request.path;

    if (ttlSeconds <= 0 || !isCacheable(request.method, path)) {
      next();

      return;
    }

    const authorization = request.headers.authorization ?? "";
    const organizationId =
      typeof request.headers["x-organization-id"] === "string"
        ? request.headers["x-organization-id"]
        : "";
    const key = keyFor(authorization, organizationId, request.originalUrl);
    const cached = entries.get(key);

    if (cached && cached.expiresAt > now()) {
      response.setHeader("X-Cache", "HIT");

      if (cached.cacheControl) {
        response.setHeader("Cache-Control", cached.cacheControl);
      }

      if (matchesEtag(request.headers["if-none-match"], cached.etag)) {
        if (cached.etag) {
          response.setHeader("ETag", cached.etag);
        }

        response.status(304).end();

        return;
      }

      if (cached.etag) {
        response.setHeader("ETag", cached.etag);
      }

      response
        .status(200)
        .type(cached.contentType ?? "application/json")
        .send(cached.body);

      return;
    }

    response.setHeader("X-Cache", "MISS");

    const send = response.send.bind(response);
    response.send = ((body: unknown) => {
      if (response.statusCode === 200 && typeof body === "string") {
        const etag = response.getHeader("ETag");
        const cacheControl = response.getHeader("Cache-Control");
        const contentType = response.getHeader("Content-Type");

        entries.set(key, {
          body,
          contentType: typeof contentType === "string" ? contentType : undefined,
          cacheControl: typeof cacheControl === "string" ? cacheControl : undefined,
          etag: typeof etag === "string" ? etag : undefined,
          expiresAt: now() + ttlSeconds * 1000,
        });
        prune();
      }

      return send(body);
    }) as typeof response.send;

    next();
  };
}
