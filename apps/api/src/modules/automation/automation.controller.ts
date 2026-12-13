import {
  automationProjectParamsSchema,
  automationRuleParamsSchema,
  automationRunQuerySchema,
  createAutomationRuleRequestSchema,
  updateAutomationRuleRequestSchema,
} from "../../lib/contracts/automation.js";

import type { AutomationActionResult } from "../../lib/contracts/automation.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type { AutomationRuleRecord, AutomationRunRecord } from "./automation.repository.js";
import type { AutomationService } from "./automation.service.js";
import type { Request, Response } from "express";

export function publicAutomationRule(rule: AutomationRuleRecord) {
  return {
    id: rule.id,
    projectId: rule.projectId,
    name: rule.name,
    triggerType: rule.triggerType,
    triggerConfig: rule.triggerConfig,
    actions: rule.actions,
    enabled: rule.enabled,
    createdById: rule.createdById,
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  };
}

export function publicAutomationRun(run: AutomationRunRecord) {
  return {
    id: run.id,
    ruleId: run.ruleId,
    cardId: run.cardId,
    eventId: run.eventId,
    status: run.status,
    actionsResult: (Array.isArray(run.actionsResult)
      ? run.actionsResult
      : []) as AutomationActionResult[],
    error: run.error,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt.toISOString(),
  };
}

export interface AutomationController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
  runs(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createAutomationController(service: AutomationService): AutomationController {
  return {
    async list(context, request, response) {
      const { projectId } = automationProjectParamsSchema.parse(request.params);
      const rules = await service.listRules(context, projectId);

      response.status(200).json({ rules: rules.map(publicAutomationRule) });
    },

    async create(context, request, response) {
      const { projectId } = automationProjectParamsSchema.parse(request.params);
      const input = createAutomationRuleRequestSchema.parse(request.body);
      const rule = await service.createRule(context, projectId, input);

      response.status(201).json({ rule: publicAutomationRule(rule) });
    },

    async update(context, request, response) {
      const { ruleId } = automationRuleParamsSchema.parse(request.params);
      const input = updateAutomationRuleRequestSchema.parse(request.body);
      const rule = await service.updateRule(context, ruleId, input);

      response.status(200).json({ rule: publicAutomationRule(rule) });
    },

    async remove(context, request, response) {
      const { ruleId } = automationRuleParamsSchema.parse(request.params);

      await service.removeRule(context, ruleId);

      response.status(204).send();
    },

    async runs(context, request, response) {
      const { ruleId } = automationRuleParamsSchema.parse(request.params);
      const query = automationRunQuerySchema.parse(request.query);
      const page = await service.listRuns(context, ruleId, query);

      response.status(200).json({
        runs: page.runs.map(publicAutomationRun),
        nextCursor: page.nextCursor,
      });
    },
  };
}
