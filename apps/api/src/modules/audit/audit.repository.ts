import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { AuditLogQuery } from "../../lib/contracts/audit.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Prisma.JsonValue;
  ip: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export interface AuditLogCursor {
  createdAt: Date;
  id: string;
}

export interface CreateAuditLogInput {
  organizationId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  userAgent: string | null;
}

export interface AuditServiceRepository {
  create(input: CreateAuditLogInput): Promise<AuditLogRecord>;
  list(
    tenant: TenantContext,
    query: AuditLogQuery,
    cursor: AuditLogCursor | undefined,
  ): Promise<AuditLogRecord[]>;
}

const auditSelect = {
  id: true,
  actorId: true,
  action: true,
  entityType: true,
  entityId: true,
  metadata: true,
  ip: true,
  userAgent: true,
  createdAt: true,
  actor: { select: { name: true } },
} satisfies Prisma.AuditLogSelect;

export function encodeAuditCursor(cursor: AuditLogCursor): string {
  return Buffer.from(`${cursor.createdAt.toISOString()}|${cursor.id}`).toString("base64url");
}

export function decodeAuditCursor(value: string | undefined): AuditLogCursor | undefined {
  if (value === undefined) {
    return undefined;
  }

  const decoded = Buffer.from(value, "base64url").toString("utf8");
  const separator = decoded.lastIndexOf("|");
  const createdAt = new Date(decoded.slice(0, separator));
  const id = decoded.slice(separator + 1);

  if (separator <= 0 || Number.isNaN(createdAt.getTime()) || id.length === 0) {
    return undefined;
  }

  return { createdAt, id };
}

function rangeFilter(query: AuditLogQuery): Prisma.DateTimeFilter | undefined {
  if (!query.from && !query.to) {
    return undefined;
  }

  return {
    ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
    ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
  };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const auditServiceRepository: AuditServiceRepository = {
  async create(input) {
    const log = await prisma.auditLog.create({
      data: {
        organizationId: input.organizationId,
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata as Prisma.InputJsonValue,
        ip: input.ip,
        userAgent: input.userAgent,
      },
      select: auditSelect,
    });

    return {
      ...log,
      actorName: log.actor?.name ?? null,
    };
  },

  async list(tenant, query, cursor) {
    const createdAt = rangeFilter(query);
    const logs = await prisma.auditLog.findMany({
      where: {
        ...tenantWhere(tenant),
        ...(query.actor ? { actorId: query.actor } : {}),
        ...(query.action ? { action: query.action } : {}),
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.entityId ? { entityId: query.entityId } : {}),
        ...(createdAt ? { createdAt } : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      select: auditSelect,
    });

    return logs.map((log) => ({
      ...log,
      actorName: log.actor?.name ?? null,
    }));
  },
};

export { UUID_PATTERN };
