import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { AutomationAction, AutomationRunQuery } from "../../lib/contracts/automation.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { AutomationRunStatus, Prisma } from "@prisma/client";

export interface AutomationProjectRecord {
  id: string;
  name: string;
  archivedAt: Date | null;
}

export interface AutomationListRecord {
  id: string;
  name: string;
  boardId: string;
  projectId: string;
  archivedAt: Date | null;
  boardArchivedAt: Date | null;
}

export interface AutomationLabelRecord {
  id: string;
  name: string;
  boardId: string;
  projectId: string;
}

export interface AutomationRuleTriggerConfig {
  toListId: string;
  fromListId?: string;
}

export interface AutomationRuleRecord {
  id: string;
  projectId: string;
  name: string;
  triggerType: "card.moved";
  triggerConfig: AutomationRuleTriggerConfig;
  actions: AutomationAction[];
  enabled: boolean;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AutomationRunRecord {
  id: string;
  ruleId: string;
  cardId: string | null;
  eventId: string;
  status: AutomationRunStatus;
  actionsResult: unknown;
  error: string | null;
  startedAt: Date;
  finishedAt: Date;
  createdAt: Date;
}

export interface AutomationRunCursor {
  createdAt: Date;
  id: string;
}

export interface AutomationCardRecord {
  id: string;
  title: string;
  boardId: string;
  listId: string;
  projectId: string;
  boardArchivedAt: Date | null;
  listArchivedAt: Date | null;
  listName: string;
  boardName: string;
}

export interface CreateAutomationRuleRecordInput {
  name: string;
  triggerConfig: AutomationRuleTriggerConfig;
  actions: AutomationAction[];
  enabled: boolean;
}

export interface UpdateAutomationRuleRecordInput {
  name?: string;
  triggerConfig?: AutomationRuleTriggerConfig;
  actions?: AutomationAction[];
  enabled?: boolean;
}

export interface FinishAutomationRunInput {
  status: AutomationRunStatus;
  actionsResult: unknown;
  error: string | null;
}

export interface AutomationNotificationInput {
  organizationId: string;
  userId: string;
  title: string;
  body: string;
  dedupeKey: string;
  data: Prisma.InputJsonValue;
}

export interface AutomationServiceRepository {
  findProject(tenant: TenantContext, projectId: string): Promise<AutomationProjectRecord | null>;
  findList(tenant: TenantContext, listId: string): Promise<AutomationListRecord | null>;
  findLabel(tenant: TenantContext, labelId: string): Promise<AutomationLabelRecord | null>;
  list(tenant: TenantContext, projectId: string): Promise<AutomationRuleRecord[]>;
  findById(tenant: TenantContext, ruleId: string): Promise<AutomationRuleRecord | null>;
  create(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    input: CreateAutomationRuleRecordInput,
  ): Promise<AutomationRuleRecord>;
  update(
    tenant: TenantContext,
    ruleId: string,
    input: UpdateAutomationRuleRecordInput,
  ): Promise<AutomationRuleRecord | null>;
  remove(tenant: TenantContext, ruleId: string): Promise<boolean>;
  listMatching(
    tenant: TenantContext,
    projectId: string,
    input: { toListId: string; fromListId: string },
  ): Promise<AutomationRuleRecord[]>;
  findCard(tenant: TenantContext, cardId: string): Promise<AutomationCardRecord | null>;
  findActiveMember(tenant: TenantContext, userId: string): Promise<boolean>;
  addAssignee(tenant: TenantContext, cardId: string, userId: string): Promise<boolean>;
  addLabel(tenant: TenantContext, cardId: string, labelId: string): Promise<boolean>;
  removeLabel(tenant: TenantContext, cardId: string, labelId: string): Promise<boolean>;
  createNotification(input: AutomationNotificationInput): Promise<boolean>;
  findRun(ruleId: string, eventId: string): Promise<AutomationRunRecord | null>;
  createRun(input: {
    organizationId: string;
    ruleId: string;
    cardId: string;
    eventId: string;
    startedAt: Date;
  }): Promise<AutomationRunRecord>;
  finishRun(
    tenant: TenantContext,
    runId: string,
    input: FinishAutomationRunInput,
  ): Promise<AutomationRunRecord>;
  listRuns(
    tenant: TenantContext,
    ruleId: string,
    query: AutomationRunQuery,
    cursor: AutomationRunCursor | undefined,
  ): Promise<AutomationRunRecord[]>;
}

const ruleSelect = {
  id: true,
  projectId: true,
  name: true,
  triggerType: true,
  triggerConfig: true,
  actions: true,
  enabled: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AutomationRuleSelect;

const runSelect = {
  id: true,
  ruleId: true,
  cardId: true,
  eventId: true,
  status: true,
  actionsResult: true,
  error: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
} satisfies Prisma.AutomationRunSelect;

function mapRule(rule: {
  id: string;
  projectId: string;
  name: string;
  triggerType: string;
  triggerConfig: Prisma.JsonValue;
  actions: Prisma.JsonValue;
  enabled: boolean;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AutomationRuleRecord {
  const triggerConfig =
    typeof rule.triggerConfig === "object" && rule.triggerConfig !== null
      ? (rule.triggerConfig as unknown as AutomationRuleTriggerConfig)
      : { toListId: "" };
  const actions = Array.isArray(rule.actions)
    ? (rule.actions as unknown as AutomationAction[])
    : [];

  return {
    id: rule.id,
    projectId: rule.projectId,
    name: rule.name,
    triggerType: "card.moved",
    triggerConfig,
    actions,
    enabled: rule.enabled,
    createdById: rule.createdById,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  };
}

export function encodeRunCursor(cursor: AutomationRunCursor): string {
  return Buffer.from(`${cursor.createdAt.toISOString()}|${cursor.id}`).toString("base64url");
}

export function decodeRunCursor(value: string | undefined): AutomationRunCursor | undefined {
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

export const automationServiceRepository: AutomationServiceRepository = {
  findProject(tenant, projectId) {
    return prisma.project.findFirst({
      where: { id: projectId, ...tenantWhere(tenant), deletedAt: null },
      select: { id: true, name: true, archivedAt: true },
    });
  },

  findList(tenant, listId) {
    return prisma.list
      .findFirst({
        where: {
          id: listId,
          ...tenantWhere(tenant),
          board: { deletedAt: null, project: { deletedAt: null } },
        },
        select: {
          id: true,
          name: true,
          boardId: true,
          archivedAt: true,
          board: {
            select: {
              projectId: true,
              archivedAt: true,
            },
          },
        },
      })
      .then((list) =>
        list
          ? {
              id: list.id,
              name: list.name,
              boardId: list.boardId,
              projectId: list.board.projectId,
              archivedAt: list.archivedAt,
              boardArchivedAt: list.board.archivedAt,
            }
          : null,
      );
  },

  findLabel(tenant, labelId) {
    return prisma.label
      .findFirst({
        where: {
          id: labelId,
          ...tenantWhere(tenant),
          board: { deletedAt: null, project: { deletedAt: null } },
        },
        select: {
          id: true,
          name: true,
          boardId: true,
          board: { select: { projectId: true } },
        },
      })
      .then((label) =>
        label
          ? {
              id: label.id,
              name: label.name,
              boardId: label.boardId,
              projectId: label.board.projectId,
            }
          : null,
      );
  },

  async list(tenant, projectId) {
    const rules = await prisma.automationRule.findMany({
      where: { ...tenantWhere(tenant), projectId, project: { deletedAt: null } },
      orderBy: [{ createdAt: "desc" }],
      select: ruleSelect,
    });

    return rules.map(mapRule);
  },

  async findById(tenant, ruleId) {
    const rule = await prisma.automationRule.findFirst({
      where: { id: ruleId, ...tenantWhere(tenant), project: { deletedAt: null } },
      select: ruleSelect,
    });

    return rule ? mapRule(rule) : null;
  },

  async create(tenant, projectId, userId, input) {
    const rule = await prisma.automationRule.create({
      data: {
        ...tenantWhere(tenant),
        projectId,
        name: input.name,
        triggerType: "card.moved",
        triggerConfig: input.triggerConfig as unknown as Prisma.InputJsonValue,
        actions: input.actions as unknown as Prisma.InputJsonValue,
        enabled: input.enabled,
        createdById: userId,
      },
      select: ruleSelect,
    });

    return mapRule(rule);
  },

  async update(tenant, ruleId, input) {
    const result = await prisma.automationRule.updateMany({
      where: { id: ruleId, ...tenantWhere(tenant), project: { deletedAt: null } },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.triggerConfig !== undefined
          ? { triggerConfig: input.triggerConfig as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.actions !== undefined
          ? { actions: input.actions as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return this.findById(tenant, ruleId);
  },

  async remove(tenant, ruleId) {
    const result = await prisma.automationRule.deleteMany({
      where: { id: ruleId, ...tenantWhere(tenant), project: { deletedAt: null } },
    });

    return result.count > 0;
  },

  async listMatching(tenant, projectId, input) {
    const rules = await prisma.automationRule.findMany({
      where: {
        ...tenantWhere(tenant),
        projectId,
        enabled: true,
        triggerType: "card.moved",
      },
      select: ruleSelect,
    });

    return rules.map(mapRule).filter((rule) => {
      if (rule.triggerConfig.toListId !== input.toListId) {
        return false;
      }

      return (
        rule.triggerConfig.fromListId === undefined ||
        rule.triggerConfig.fromListId === input.fromListId
      );
    });
  },

  findCard(tenant, cardId) {
    return prisma.card
      .findFirst({
        where: { id: cardId, ...tenantWhere(tenant), deletedAt: null },
        select: {
          id: true,
          title: true,
          boardId: true,
          listId: true,
          board: {
            select: {
              projectId: true,
              archivedAt: true,
            },
          },
          list: {
            select: {
              name: true,
              archivedAt: true,
            },
          },
        },
      })
      .then((card) =>
        card
          ? {
              id: card.id,
              title: card.title,
              boardId: card.boardId,
              listId: card.listId,
              projectId: card.board.projectId,
              boardArchivedAt: card.board.archivedAt,
              listArchivedAt: card.list.archivedAt,
              listName: card.list.name,
              boardName: "",
            }
          : null,
      );
  },

  async findActiveMember(tenant, userId) {
    const membership = await prisma.membership.findFirst({
      where: { ...tenantWhere(tenant), userId, status: "active" },
      select: { id: true },
    });

    return membership !== null;
  },

  async addAssignee(tenant, cardId, userId) {
    const existing = await prisma.cardAssignee.findUnique({
      where: { cardId_userId: { cardId, userId } },
      select: { cardId: true },
    });

    if (existing) {
      return false;
    }

    await prisma.cardAssignee.create({
      data: { ...tenantWhere(tenant), cardId, userId },
    });

    return true;
  },

  async addLabel(tenant, cardId, labelId) {
    const existing = await prisma.cardLabel.findUnique({
      where: { cardId_labelId: { cardId, labelId } },
      select: { cardId: true },
    });

    if (existing) {
      return false;
    }

    await prisma.cardLabel.create({
      data: { ...tenantWhere(tenant), cardId, labelId },
    });

    return true;
  },

  async removeLabel(tenant, cardId, labelId) {
    const result = await prisma.cardLabel.deleteMany({
      where: { ...tenantWhere(tenant), cardId, labelId },
    });

    return result.count > 0;
  },

  async createNotification(input) {
    try {
      await prisma.notification.create({
        data: {
          organizationId: input.organizationId,
          userId: input.userId,
          type: "assignment",
          title: input.title,
          body: input.body,
          data: input.data,
          dedupeKey: input.dedupeKey,
        },
      });

      return true;
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        (error as { code?: unknown }).code === "P2002"
      ) {
        return false;
      }

      throw error;
    }
  },

  findRun(ruleId, eventId) {
    return prisma.automationRun.findUnique({
      where: { ruleId_eventId: { ruleId, eventId } },
      select: runSelect,
    });
  },

  createRun(input) {
    return prisma.automationRun.create({
      data: {
        organizationId: input.organizationId,
        ruleId: input.ruleId,
        cardId: input.cardId,
        eventId: input.eventId,
        status: "success",
        actionsResult: [],
        startedAt: input.startedAt,
        finishedAt: new Date(input.startedAt.getTime()),
      },
      select: runSelect,
    });
  },

  finishRun(_tenant, runId, input) {
    return prisma.automationRun
      .update({
        where: { id: runId },
        data: {
          status: input.status,
          actionsResult: input.actionsResult as Prisma.InputJsonValue,
          error: input.error,
          finishedAt: new Date(),
        },
        select: runSelect,
      })
      .then((run) => run);
  },

  async listRuns(tenant, ruleId, query, cursor) {
    const runs = await prisma.automationRun.findMany({
      where: {
        ...tenantWhere(tenant),
        ruleId,
        ...(query.status ? { status: query.status } : {}),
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
      select: runSelect,
    });

    return runs;
  },
};
