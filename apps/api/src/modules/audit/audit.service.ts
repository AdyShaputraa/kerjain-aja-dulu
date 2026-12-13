import { AppError } from "../../lib/app-error.js";

import { decodeAuditCursor, encodeAuditCursor } from "./audit.repository.js";

import type { AuditLogQuery } from "../../lib/contracts/audit.js";
import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { RbacPolicy } from "../rbac/rbac.policy.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type { AuditLogRecord, AuditServiceRepository } from "./audit.repository.js";

export interface AuditRecordInput {
  organizationId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
}

export interface AuditWriter {
  record(input: AuditRecordInput): Promise<void>;
}

export interface AuditLogView extends Omit<AuditLogRecord, "metadata"> {
  metadata: Record<string, unknown>;
}

export interface AuditPage {
  logs: AuditLogView[];
  nextCursor: string | null;
}

export interface AuditService extends AuditWriter {
  list(context: AuthContext, query: AuditLogQuery): Promise<AuditPage>;
}

export interface AuditServiceDeps {
  repository: AuditServiceRepository;
  policy: RbacPolicy;
  events?: DomainEventPublisher;
  now?: () => Date;
}

const SENSITIVE_KEY = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|otp|code/i;
const MAX_KEYS = 40;
const MAX_DEPTH = 3;

function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }

  if (depth >= MAX_DEPTH) {
    return "[truncated]";
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((entry) => sanitize(entry, depth + 1));
  }

  if (typeof value === "object") {
    const output: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(value as Record<string, unknown>).slice(
      0,
      MAX_KEYS,
    )) {
      if (SENSITIVE_KEY.test(key)) {
        continue;
      }

      output[key] = sanitize(entry, depth + 1);
    }

    return output;
  }

  return null;
}

function metadataRecord(value: unknown): Record<string, unknown> {
  const sanitized = sanitize(value);

  return typeof sanitized === "object" && sanitized !== null && !Array.isArray(sanitized)
    ? (sanitized as Record<string, unknown>)
    : {};
}

export function createAuditService(deps: AuditServiceDeps): AuditService {
  const now = deps.now ?? (() => new Date());

  return {
    async record(input) {
      const metadata = metadataRecord(input.metadata ?? {});
      const log = await deps.repository.create({
        organizationId: input.organizationId,
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata,
        ip: input.ip?.slice(0, 200) ?? null,
        userAgent: input.userAgent?.slice(0, 300) ?? null,
      });

      deps.events?.publish({
        name: "audit.recorded",
        organizationId: input.organizationId,
        actorId: input.actorId ?? "system",
        occurredAt: now(),
        payload: {
          entityId: log.id,
          version: log.createdAt.toISOString(),
          auditId: log.id,
          action: log.action,
          entityType: log.entityType,
        },
        dedupeKey: `audit.recorded:${log.id}`,
      });
    },

    async list(context, query) {
      deps.policy.requireOrgRole(context.role, ["owner", "admin"]);

      const cursor = decodeAuditCursor(query.cursor);

      if (query.cursor !== undefined && cursor === undefined) {
        throw new AppError(400, "Validation Error", "The audit cursor is invalid.", {
          code: "INVALID_CURSOR",
          errors: [{ path: "cursor", message: "Use the cursor returned by the previous page." }],
        });
      }

      const logs = await deps.repository.list(context.tenant, query, cursor);
      const hasMore = logs.length > query.limit;
      const page = hasMore ? logs.slice(0, query.limit) : logs;
      const last = page.at(-1);

      return {
        logs: page.map((log) => ({ ...log, metadata: metadataRecord(log.metadata) })),
        nextCursor:
          hasMore && last ? encodeAuditCursor({ createdAt: last.createdAt, id: last.id }) : null,
      };
    },
  };
}
