import {
  accountDeletionCancelRequestSchema,
  accountDeletionRequestSchema,
  exportParamsSchema,
  updateRetentionRequestSchema,
} from "../../lib/contracts/privacy.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  AccountDeletionRecord,
  DataExportRecord,
  RetentionRecord,
} from "./privacy.repository.js";
import type { PrivacyService } from "./privacy.service.js";
import type { Request, Response } from "express";

export function publicDataExport(record: DataExportRecord) {
  return {
    id: record.id,
    status: record.status,
    error: record.error,
    expiresAt: record.expiresAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export function publicAccountDeletion(record: AccountDeletionRecord) {
  return {
    id: record.id,
    status: record.status,
    requestedAt: record.requestedAt.toISOString(),
    scheduledFor: record.scheduledFor.toISOString(),
    reason: record.reason,
  };
}

export function publicRetention(record: RetentionRecord) {
  return {
    activityDays: record.activityDays,
    notificationDays: record.notificationDays,
    exportHours: record.exportHours,
    updatedAt: record.updatedAt.toISOString(),
  };
}

export interface PrivacyController {
  listExports(context: AuthContext, response: Response): Promise<void>;
  requestExport(context: AuthContext, response: Response): Promise<void>;
  getExport(context: AuthContext, request: Request, response: Response): Promise<void>;
  downloadExport(context: AuthContext, request: Request, response: Response): Promise<void>;
  getDeletion(context: AuthContext, response: Response): Promise<void>;
  requestDeletion(context: AuthContext, request: Request, response: Response): Promise<void>;
  cancelDeletion(context: AuthContext, response: Response): Promise<void>;
  cancelDeletionForUser(userId: string, response: Response): Promise<void>;
  cancelDeletionWithCredentials(request: Request, response: Response): Promise<void>;
  getRetention(context: AuthContext, response: Response): Promise<void>;
  updateRetention(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createPrivacyController(service: PrivacyService): PrivacyController {
  return {
    async listExports(context, response) {
      const records = await service.listExports(context);

      response.status(200).json({ exports: records.map(publicDataExport) });
    },

    async requestExport(context, response) {
      const record = await service.requestExport(context);

      response.status(202).json({ export: publicDataExport(record) });
    },

    async getExport(context, request, response) {
      const { exportId } = exportParamsSchema.parse(request.params);
      const record = await service.getExport(context, exportId);

      response.status(200).json({ export: publicDataExport(record) });
    },

    async downloadExport(context, request, response) {
      const { exportId } = exportParamsSchema.parse(request.params);
      const download = await service.downloadExport(context, exportId);

      response.status(200).json(download);
    },

    async getDeletion(context, response) {
      const deletion = await service.getDeletion(context);

      response.status(200).json({
        deletion: deletion ? publicAccountDeletion(deletion) : null,
      });
    },

    async requestDeletion(context, request, response) {
      const input = accountDeletionRequestSchema.parse(request.body);
      const deletion = await service.requestDeletion(context, input);

      response.status(202).json({ deletion: publicAccountDeletion(deletion) });
    },

    async cancelDeletion(context, response) {
      const deletion = await service.cancelDeletion(context);

      response.status(200).json({ deletion: publicAccountDeletion(deletion) });
    },

    async cancelDeletionForUser(userId, response) {
      const deletion = await service.cancelDeletionForUser(userId);

      response.status(200).json({ deletion: publicAccountDeletion(deletion) });
    },

    async cancelDeletionWithCredentials(request, response) {
      const input = accountDeletionCancelRequestSchema.parse(request.body);
      const deletion = await service.cancelDeletionWithCredentials(input, {
        ip: request.ip,
        userAgent: request.headers["user-agent"] ?? undefined,
      });

      response.status(200).json({ deletion: publicAccountDeletion(deletion) });
    },

    async getRetention(context, response) {
      const retention = await service.getRetention(context);

      response.status(200).json({ retention: publicRetention(retention) });
    },

    async updateRetention(context, request, response) {
      const input = updateRetentionRequestSchema.parse(request.body);
      const retention = await service.updateRetention(context, input);

      response.status(200).json({ retention: publicRetention(retention) });
    },
  };
}
