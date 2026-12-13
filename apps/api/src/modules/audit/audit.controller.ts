import { auditLogQuerySchema } from "../../lib/contracts/audit.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { AuditService } from "./audit.service.js";
import type { Request, Response } from "express";

export interface AuditController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createAuditController(service: AuditService): AuditController {
  return {
    async list(context, request, response) {
      const query = auditLogQuerySchema.parse(request.query);
      const page = await service.list(context, query);

      response.status(200).json({
        logs: page.logs.map((log) => ({
          id: log.id,
          actorId: log.actorId,
          actorName: log.actorName,
          action: log.action,
          entityType: log.entityType,
          entityId: log.entityId,
          metadata: log.metadata,
          ip: log.ip,
          userAgent: log.userAgent,
          createdAt: log.createdAt.toISOString(),
        })),
        nextCursor: page.nextCursor,
      });
    },
  };
}
