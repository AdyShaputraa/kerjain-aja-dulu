import {
  burndownQuerySchema,
  projectReportParamsSchema,
  reportRangeQuerySchema,
} from "../../lib/contracts/reports.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ReportsService } from "./reports.service.js";
import type { Request, Response } from "express";

export interface ReportsController {
  summary(context: AuthContext, request: Request, response: Response): Promise<void>;
  workload(context: AuthContext, request: Request, response: Response): Promise<void>;
  burndown(context: AuthContext, request: Request, response: Response): Promise<void>;
  throughput(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createReportsController(service: ReportsService): ReportsController {
  return {
    async summary(context, request, response) {
      const { projectId } = projectReportParamsSchema.parse(request.params);
      const query = reportRangeQuerySchema.parse(request.query);
      const summary = await service.summary(context, projectId, query);

      response.status(200).json({ summary });
    },

    async workload(context, request, response) {
      const { projectId } = projectReportParamsSchema.parse(request.params);
      const query = reportRangeQuerySchema.parse(request.query);
      const workload = await service.workload(context, projectId, query);

      response.status(200).json({ workload });
    },

    async burndown(context, request, response) {
      const { projectId } = projectReportParamsSchema.parse(request.params);
      const query = burndownQuerySchema.parse(request.query);
      const burndown = await service.burndown(context, projectId, query);

      response.status(200).json({ burndown });
    },

    async throughput(context, request, response) {
      const { projectId } = projectReportParamsSchema.parse(request.params);
      const throughput = await service.throughput(context, projectId);

      response.status(200).json({ throughput });
    },
  };
}
