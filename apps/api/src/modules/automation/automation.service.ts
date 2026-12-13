import { createHash } from "node:crypto";

import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import { decodeRunCursor, encodeRunCursor } from "./automation.repository.js";

import type {
  AutomationAction,
  AutomationActionResult,
  AutomationRunQuery,
  CreateAutomationRuleRequest,
  UpdateAutomationRuleRequest,
} from "../../lib/contracts/automation.js";
import type {
  DomainEvent,
  DomainEventName,
  DomainEventPublisher,
} from "../../lib/domain-events.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  AutomationProjectRecord,
  AutomationRuleRecord,
  AutomationRunRecord,
  AutomationServiceRepository,
} from "./automation.repository.js";
import type { Logger } from "pino";

export interface AutomationJob {
  organizationId: string;
  ruleId: string;
  cardId: string;
  eventId: string;
}

export interface AutomationJobQueue {
  enqueue(job: AutomationJob, jobId: string): Promise<boolean>;
}

export interface AutomationRunPage {
  runs: AutomationRunRecord[];
  nextCursor: string | null;
}

export interface AutomationServiceDeps {
  repository: AutomationServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  queue?: AutomationJobQueue;
  audit?: AuditWriter;
  logger?: Pick<Logger, "info" | "warn">;
  now?: () => Date;
}

export interface AutomationService {
  listRules(context: AuthContext, projectId: string): Promise<AutomationRuleRecord[]>;
  createRule(
    context: AuthContext,
    projectId: string,
    input: CreateAutomationRuleRequest,
  ): Promise<AutomationRuleRecord>;
  updateRule(
    context: AuthContext,
    ruleId: string,
    input: UpdateAutomationRuleRequest,
  ): Promise<AutomationRuleRecord>;
  removeRule(context: AuthContext, ruleId: string): Promise<void>;
  listRuns(
    context: AuthContext,
    ruleId: string,
    query: AutomationRunQuery,
  ): Promise<AutomationRunPage>;
  evaluateCardMoved(event: DomainEvent): Promise<number>;
  executeRun(job: AutomationJob): Promise<AutomationRunRecord | null>;
}

function invalidAction(message: string, path: string): AppError {
  return new AppError(400, "Validation Error", message, {
    code: "INVALID_AUTOMATION_ACTION",
    errors: [{ path, message }],
  });
}

function jobIdFor(job: AutomationJob): string {
  return createHash("sha256").update(`${job.ruleId}:${job.cardId}:${job.eventId}`).digest("hex");
}

function payloadString(event: DomainEvent, key: string): string | null {
  const value = event.payload[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

export function createAutomationService(deps: AutomationServiceDeps): AutomationService {
  const now = deps.now ?? (() => new Date());
  const logger = deps.logger;

  async function requireAdmin(
    context: AuthContext,
    projectId: string,
  ): Promise<AutomationProjectRecord> {
    const project = requireTenantResource(
      await deps.repository.findProject(context.tenant, projectId),
    );
    const resolution = await deps.authorizer.authorize(context, project.id, "content:update");

    if (resolution.effective.role !== "owner" && resolution.effective.role !== "admin") {
      throw new AppError(403, "Forbidden", "Only project admins can manage automation rules.", {
        code: "AUTOMATION_ADMIN_REQUIRED",
      });
    }

    return project;
  }

  async function validateRule(
    context: AuthContext,
    projectId: string,
    input: Pick<CreateAutomationRuleRequest, "triggerConfig" | "actions">,
  ): Promise<void> {
    if (input.triggerConfig.fromListId !== undefined) {
      const fromList = requireTenantResource(
        await deps.repository.findList(context.tenant, input.triggerConfig.fromListId),
      );

      if (
        fromList.projectId !== projectId ||
        fromList.archivedAt !== null ||
        fromList.boardArchivedAt !== null
      ) {
        throw new AppError(400, "Validation Error", "The source list is not available.", {
          code: "INVALID_TRIGGER_LIST",
          errors: [
            {
              path: "triggerConfig.fromListId",
              message: "Choose an active list in this project.",
            },
          ],
        });
      }
    }

    const toList = requireTenantResource(
      await deps.repository.findList(context.tenant, input.triggerConfig.toListId),
    );

    if (
      toList.projectId !== projectId ||
      toList.archivedAt !== null ||
      toList.boardArchivedAt !== null
    ) {
      throw new AppError(400, "Validation Error", "The target list is not available.", {
        code: "INVALID_TRIGGER_LIST",
        errors: [
          { path: "triggerConfig.toListId", message: "Choose an active list in this project." },
        ],
      });
    }

    for (const [index, action] of input.actions.entries()) {
      const path = `actions.${index}`;

      if (action.type === "set_assignee" || action.type === "send_notification") {
        if (!(await deps.repository.findActiveMember(context.tenant, action.userId))) {
          throw invalidAction("The target user is not an active member.", `${path}.userId`);
        }
      }

      if (action.type === "add_label" || action.type === "remove_label") {
        const label = requireTenantResource(
          await deps.repository.findLabel(context.tenant, action.labelId),
        );

        if (label.projectId !== projectId) {
          throw invalidAction("The label is not part of this project.", `${path}.labelId`);
        }
      }
    }
  }

  async function publish(
    name: DomainEventName,
    rule: AutomationRuleRecord,
    context: AuthContext,
    extra: Record<string, string | number | boolean | null | string[]> = {},
  ): Promise<void> {
    deps.events?.publish({
      name,
      organizationId: context.organizationId,
      actorId: context.userId,
      occurredAt: now(),
      payload: {
        entityId: rule.id,
        version: rule.updatedAt.toISOString(),
        ruleId: rule.id,
        projectId: rule.projectId,
        ...extra,
      },
      dedupeKey: `${name}:${rule.id}:${rule.updatedAt.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  async function executeAction(
    tenant: { organizationId: string },
    rule: AutomationRuleRecord,
    card: { id: string; boardId: string },
    job: AutomationJob,
    action: AutomationAction,
  ): Promise<AutomationActionResult> {
    if (action.type === "set_assignee") {
      if (!(await deps.repository.findActiveMember(tenant, action.userId))) {
        return {
          type: action.type,
          status: "failed",
          message: "The assignee is no longer an active member.",
        };
      }

      const added = await deps.repository.addAssignee(tenant, card.id, action.userId);

      return {
        type: action.type,
        status: added ? "success" : "skipped",
        message: added ? null : "The assignee was already on the card.",
      };
    }

    if (action.type === "add_label" || action.type === "remove_label") {
      const label = await deps.repository.findLabel(tenant, action.labelId);

      if (label === null || label.boardId !== card.boardId) {
        return {
          type: action.type,
          status: "failed",
          message: "The label is no longer available on this board.",
        };
      }

      const changed =
        action.type === "add_label"
          ? await deps.repository.addLabel(tenant, card.id, action.labelId)
          : await deps.repository.removeLabel(tenant, card.id, action.labelId);

      return {
        type: action.type,
        status: changed ? "success" : "skipped",
        message: changed
          ? null
          : action.type === "add_label"
            ? "The label was already on the card."
            : "The label was not on the card.",
      };
    }

    if (!(await deps.repository.findActiveMember(tenant, action.userId))) {
      return {
        type: action.type,
        status: "failed",
        message: "The notification recipient is no longer an active member.",
      };
    }

    const created = await deps.repository.createNotification({
      organizationId: tenant.organizationId,
      userId: action.userId,
      title: action.title ?? `Automation "${rule.name}" ran`,
      body: action.body ?? `An automation rule ran for a card you follow.`,
      dedupeKey: `automation:${job.ruleId}:${job.eventId}:${action.userId}`,
      data: {
        automationRuleId: job.ruleId,
        cardId: card.id,
        eventId: job.eventId,
      },
    });

    return {
      type: action.type,
      status: created ? "success" : "skipped",
      message: created ? null : "A notification for this run already exists.",
    };
  }

  return {
    async listRules(context, projectId) {
      const project = requireTenantResource(
        await deps.repository.findProject(context.tenant, projectId),
      );

      await deps.authorizer.authorize(context, project.id, "content:read");

      return deps.repository.list(context.tenant, projectId);
    },

    async createRule(context, projectId, input) {
      const project = await requireAdmin(context, projectId);

      if (project.archivedAt !== null) {
        throw new AppError(409, "Conflict", "The project is archived.", {
          code: "PROJECT_ARCHIVED",
        });
      }

      await validateRule(context, projectId, input);

      const rule = await deps.repository.create(context.tenant, projectId, context.userId, {
        name: input.name,
        triggerConfig: input.triggerConfig,
        actions: input.actions,
        enabled: input.enabled,
      });

      await publish("automation_rule.created", rule, context, { enabled: rule.enabled });
      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "automation_rule.created",
        entityType: "automation_rule",
        entityId: rule.id,
        metadata: { projectId, enabled: rule.enabled, actionCount: rule.actions.length },
      });

      return rule;
    },

    async updateRule(context, ruleId, input) {
      const existing = requireTenantResource(
        await deps.repository.findById(context.tenant, ruleId),
      );

      await requireAdmin(context, existing.projectId);

      const triggerConfig = input.triggerConfig ?? existing.triggerConfig;
      const actions = input.actions ?? existing.actions;

      if (
        triggerConfig.fromListId !== undefined &&
        triggerConfig.fromListId === triggerConfig.toListId
      ) {
        throw new AppError(400, "Validation Error", "The source and target lists must differ.", {
          code: "INVALID_TRIGGER_LIST",
          errors: [
            {
              path: "triggerConfig.fromListId",
              message: "Choose a different source list.",
            },
          ],
        });
      }

      await validateRule(context, existing.projectId, { triggerConfig, actions });

      const updated = requireTenantResource(
        await deps.repository.update(context.tenant, ruleId, {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.triggerConfig !== undefined ? { triggerConfig: input.triggerConfig } : {}),
          ...(input.actions !== undefined ? { actions: input.actions } : {}),
          ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        }),
      );

      await publish("automation_rule.updated", updated, context, { enabled: updated.enabled });
      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "automation_rule.updated",
        entityType: "automation_rule",
        entityId: updated.id,
        metadata: {
          projectId: updated.projectId,
          enabled: updated.enabled,
          actionCount: updated.actions.length,
        },
      });

      return updated;
    },

    async removeRule(context, ruleId) {
      const rule = requireTenantResource(await deps.repository.findById(context.tenant, ruleId));

      await requireAdmin(context, rule.projectId);

      const removed = await deps.repository.remove(context.tenant, ruleId);

      if (!removed) {
        requireTenantResource(null);
      }

      await publish("automation_rule.deleted", rule, context);
      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "automation_rule.deleted",
        entityType: "automation_rule",
        entityId: rule.id,
        metadata: { projectId: rule.projectId },
      });
    },

    async listRuns(context, ruleId, query) {
      const rule = requireTenantResource(await deps.repository.findById(context.tenant, ruleId));

      await requireAdmin(context, rule.projectId);

      const cursor = decodeRunCursor(query.cursor);

      if (query.cursor !== undefined && cursor === undefined) {
        throw new AppError(400, "Validation Error", "The run cursor is invalid.", {
          code: "INVALID_CURSOR",
          errors: [{ path: "cursor", message: "Use the cursor returned by the previous page." }],
        });
      }

      const runs = await deps.repository.listRuns(context.tenant, ruleId, query, cursor);
      const hasMore = runs.length > query.limit;
      const page = hasMore ? runs.slice(0, query.limit) : runs;
      const last = page.at(-1);

      return {
        runs: page,
        nextCursor:
          hasMore && last ? encodeRunCursor({ createdAt: last.createdAt, id: last.id }) : null,
      };
    },

    async evaluateCardMoved(event) {
      const projectId = payloadString(event, "projectId");
      const cardId = payloadString(event, "entityId");
      const toListId = payloadString(event, "listId");
      const fromListId = payloadString(event, "fromListId");

      if (!projectId || !cardId || !toListId || !fromListId) {
        return 0;
      }

      const tenant = Object.freeze({ organizationId: event.organizationId });
      const rules = await deps.repository.listMatching(tenant, projectId, {
        toListId,
        fromListId,
      });
      let enqueued = 0;

      for (const rule of rules) {
        if (!rule.enabled) {
          continue;
        }

        const job: AutomationJob = {
          organizationId: event.organizationId,
          ruleId: rule.id,
          cardId,
          eventId: event.id,
        };

        deps.events?.publish({
          name: "automation.triggered",
          organizationId: event.organizationId,
          actorId: event.actorId,
          occurredAt: now(),
          payload: {
            entityId: cardId,
            version: event.occurredAt,
            ruleId: rule.id,
            cardId,
            projectId,
            listId: toListId,
          },
          dedupeKey: `automation.triggered:${rule.id}:${cardId}:${event.id}`,
        });

        const accepted = (await deps.queue?.enqueue(job, jobIdFor(job))) ?? false;

        if (accepted) {
          enqueued += 1;
          deps.events?.publish({
            name: "automation.job_enqueued",
            organizationId: event.organizationId,
            actorId: event.actorId,
            occurredAt: now(),
            payload: {
              entityId: rule.id,
              version: event.occurredAt,
              ruleId: rule.id,
              cardId,
              projectId,
            },
            dedupeKey: `automation.job_enqueued:${rule.id}:${event.id}`,
          });
        } else {
          logger?.warn(
            { event: "automation.enqueue_failed", ruleId: rule.id, cardId },
            "Automation job could not be enqueued",
          );
        }
      }

      return enqueued;
    },

    async executeRun(job) {
      const tenant = Object.freeze({ organizationId: job.organizationId });
      const rule = await deps.repository.findById(tenant, job.ruleId);

      if (rule === null || !rule.enabled) {
        return null;
      }

      const existing = await deps.repository.findRun(job.ruleId, job.eventId);

      if (existing !== null) {
        return existing;
      }

      const startedAt = now();
      const card = await deps.repository.findCard(tenant, job.cardId);

      if (card === null) {
        const run = await deps.repository.createRun({
          organizationId: job.organizationId,
          ruleId: job.ruleId,
          cardId: job.cardId,
          eventId: job.eventId,
          startedAt,
        });

        return deps.repository.finishRun(tenant, run.id, {
          status: "failed",
          actionsResult: [
            {
              type: "set_assignee",
              status: "failed",
              message: "The card no longer exists.",
            },
          ],
          error: "The card no longer exists.",
        });
      }

      const run = await deps.repository.createRun({
        organizationId: job.organizationId,
        ruleId: job.ruleId,
        cardId: job.cardId,
        eventId: job.eventId,
        startedAt,
      });
      const results: AutomationActionResult[] = [];

      for (const action of rule.actions) {
        try {
          results.push(await executeAction(tenant, rule, card, job, action));
        } catch (error) {
          logger?.warn(
            {
              event: "automation.action_failed",
              ruleId: rule.id,
              cardId: card.id,
              action: action.type,
              err: error instanceof Error ? error.message : "unknown",
            },
            "Automation action failed",
          );
          results.push({
            type: action.type,
            status: "failed",
            message: "The action could not be completed.",
          });
        }
      }

      const failures = results.filter((result) => result.status === "failed");

      return deps.repository.finishRun(tenant, run.id, {
        status: failures.length > 0 ? "failed" : "success",
        actionsResult: results,
        error: failures[0]?.message ?? null,
      });
    },
  };
}

export { jobIdFor };
