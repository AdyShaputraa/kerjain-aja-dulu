import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createAutomationService, jobIdFor } from "../src/modules/automation/automation.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEvent, DomainEventPublisher } from "../src/lib/domain-events";
import type {
  AutomationRuleRecord,
  AutomationRunRecord,
  AutomationServiceRepository,
} from "../src/modules/automation/automation.repository";
import type { AutomationJob } from "../src/modules/automation/automation.service";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const ruleId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const listId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const otherListId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const userId = "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const labelId = "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-01-01T00:00:00.000Z");

function context(role: AuthContext["role"] = "admin"): AuthContext {
  return {
    userId,
    membershipId: "ef0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function rule(overrides: Partial<AutomationRuleRecord> = {}): AutomationRuleRecord {
  return {
    id: ruleId,
    projectId,
    name: "Assign reviewer",
    triggerType: "card.moved",
    triggerConfig: { toListId: listId },
    actions: [{ type: "set_assignee", userId }],
    enabled: true,
    createdById: userId,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function run(overrides: Partial<AutomationRunRecord> = {}): AutomationRunRecord {
  return {
    id: "ff0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    ruleId,
    cardId,
    eventId: "event-1",
    status: "success",
    actionsResult: [],
    error: null,
    startedAt: now,
    finishedAt: now,
    createdAt: now,
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<AutomationServiceRepository> = {},
): AutomationServiceRepository {
  return {
    findProject: vi.fn(async () => ({ id: projectId, name: "Project", archivedAt: null })),
    findList: vi.fn(async (_tenant, id) => ({
      id,
      name: "List",
      boardId,
      projectId,
      archivedAt: null,
      boardArchivedAt: null,
    })),
    findLabel: vi.fn(async () => ({ id: labelId, name: "Bug", boardId, projectId })),
    list: vi.fn(async () => [rule()]),
    findById: vi.fn(async () => rule()),
    create: vi.fn(async (_tenant, _projectId, _userId, input) => ({ ...rule(), ...input })),
    update: vi.fn(async (_tenant, _ruleId, input) => ({ ...rule(), ...input })),
    remove: vi.fn(async () => true),
    listMatching: vi.fn(async () => [rule()]),
    findCard: vi.fn(async () => ({
      id: cardId,
      title: "Card",
      boardId,
      listId,
      projectId,
      boardArchivedAt: null,
      listArchivedAt: null,
      listName: "Todo",
      boardName: "Board",
    })),
    findActiveMember: vi.fn(async () => true),
    addAssignee: vi.fn(async () => true),
    addLabel: vi.fn(async () => true),
    removeLabel: vi.fn(async () => true),
    createNotification: vi.fn(async () => true),
    findRun: vi.fn(async () => null),
    createRun: vi.fn(async (input) => run({ cardId: input.cardId, eventId: input.eventId })),
    finishRun: vi.fn(async (_tenant, _runId, input) =>
      run({ status: input.status, actionsResult: input.actionsResult, error: input.error }),
    ),
    listRuns: vi.fn(async () => [run()]),
    ...overrides,
  };
}

function createAuthorizer(): ProjectAuthorizer {
  return {
    resolve: vi.fn(async (actor, id) => ({
      projectId: id,
      effective: { role: actor.role, source: "organization" as const },
    })),
    authorize: vi.fn(async (actor, id, action: RbacAction) => {
      if (!can(actor.role, action)) {
        throw new AppError(403, "Forbidden", "No permission.", { code: "FORBIDDEN" });
      }

      return { projectId: id, effective: { role: actor.role, source: "organization" as const } };
    }),
  };
}

function setup(repository = createRepository()) {
  const events: DomainEventPublisher = { publish: vi.fn() };
  const queue = { enqueue: vi.fn(async () => true) };
  const audit = { record: vi.fn(async () => undefined) };
  const service = createAutomationService({
    repository,
    authorizer: createAuthorizer(),
    events,
    queue,
    audit,
    now: () => now,
  });

  return { service, repository, events, queue, audit };
}

const validInput = {
  name: "Assign reviewer",
  triggerType: "card.moved" as const,
  triggerConfig: { toListId: listId },
  actions: [{ type: "set_assignee" as const, userId }],
  enabled: true,
};

describe("automation service", () => {
  it("lists rules for any project reader", async () => {
    const { service, repository } = setup();

    await expect(service.listRules(context("viewer"), projectId)).resolves.toHaveLength(1);
    expect(repository.list).toHaveBeenCalledWith(tenant, projectId);
  });

  it("creates a valid rule and records an audit entry", async () => {
    const { service, repository, events, audit } = setup();

    const created = await service.createRule(context(), projectId, validInput);

    expect(created.name).toBe("Assign reviewer");
    expect(repository.create).toHaveBeenCalledWith(tenant, projectId, userId, {
      name: validInput.name,
      triggerConfig: validInput.triggerConfig,
      actions: validInput.actions,
      enabled: validInput.enabled,
    });
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "automation_rule.created" }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "automation_rule.created" }),
    );
  });

  it("rejects non-admin creators and archived projects", async () => {
    const { service } = setup();

    await expect(
      service.createRule(context("member"), projectId, validInput),
    ).rejects.toMatchObject({ status: 403, code: "AUTOMATION_ADMIN_REQUIRED" });

    const archived = setup(
      createRepository({
        findProject: vi.fn(async () => ({ id: projectId, name: "P", archivedAt: now })),
      }),
    );

    await expect(
      archived.service.createRule(context(), projectId, validInput),
    ).rejects.toMatchObject({ status: 409, code: "PROJECT_ARCHIVED" });
  });

  it("validates trigger lists, members, and labels", async () => {
    const foreignList = setup(
      createRepository({
        findList: vi.fn(async (_tenant, id) => ({
          id,
          name: "List",
          boardId,
          projectId: "another-project",
          archivedAt: null,
          boardArchivedAt: null,
        })),
      }),
    );

    await expect(
      foreignList.service.createRule(context(), projectId, validInput),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_TRIGGER_LIST" });

    const archivedList = setup(
      createRepository({
        findList: vi.fn(async (_tenant, id) => ({
          id,
          name: "List",
          boardId,
          projectId,
          archivedAt: now,
          boardArchivedAt: null,
        })),
      }),
    );

    await expect(
      archivedList.service.createRule(context(), projectId, validInput),
    ).rejects.toMatchObject({ status: 400 });

    const missingMember = setup(createRepository({ findActiveMember: vi.fn(async () => false) }));

    await expect(
      missingMember.service.createRule(context(), projectId, validInput),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_AUTOMATION_ACTION" });

    const foreignLabel = setup(
      createRepository({
        findLabel: vi.fn(async () => ({
          id: labelId,
          name: "Bug",
          boardId,
          projectId: "another-project",
        })),
      }),
    );

    await expect(
      foreignLabel.service.createRule(context(), projectId, {
        ...validInput,
        actions: [{ type: "add_label", labelId }],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("updates rules, validates the merged trigger, and rejects unknown rules", async () => {
    const { service, repository, audit } = setup();

    const updated = await service.updateRule(context(), ruleId, { enabled: false });

    expect(updated.enabled).toBe(false);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "automation_rule.updated" }),
    );

    await expect(
      service.updateRule(context(), ruleId, {
        triggerConfig: { toListId: listId, fromListId: listId },
      }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_TRIGGER_LIST" });

    const missing = setup(createRepository({ findById: vi.fn(async () => null) }));
    await expect(
      missing.service.updateRule(context(), ruleId, { name: "x" }),
    ).rejects.toMatchObject({ status: 404 });
    expect(repository.update).toHaveBeenCalled();
  });

  it("deletes rules and reports missing deletes", async () => {
    const { service, audit } = setup();

    await expect(service.removeRule(context(), ruleId)).resolves.toBeUndefined();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "automation_rule.deleted" }),
    );

    const missing = setup(createRepository({ remove: vi.fn(async () => false) }));
    await expect(missing.service.removeRule(context(), ruleId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("paginates run logs for admins and rejects invalid cursors", async () => {
    const { service } = setup(
      createRepository({
        listRuns: vi.fn(async () => [run({ id: "a" }), run({ id: "b" })]),
      }),
    );

    const page = await service.listRuns(context(), ruleId, { limit: 1 });

    expect(page.runs).toHaveLength(1);
    expect(page.nextCursor).not.toBeNull();

    await expect(
      service.listRuns(context(), ruleId, { limit: 20, cursor: "bad" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURSOR" });

    await expect(service.listRuns(context("viewer"), ruleId, { limit: 20 })).rejects.toMatchObject({
      status: 403,
    });
  });

  it("evaluates matching enabled rules and enqueues idempotent jobs", async () => {
    const { service, queue, events } = setup();
    const event: DomainEvent = {
      id: "event-1",
      name: "card.moved",
      occurredAt: now.toISOString(),
      organizationId: tenant.organizationId,
      actorId: userId,
      payload: {
        entityId: cardId,
        projectId,
        listId,
        fromListId: otherListId,
      },
    };

    const count = await service.evaluateCardMoved(event);

    expect(count).toBe(1);
    expect(queue.enqueue).toHaveBeenCalledWith(
      {
        organizationId: tenant.organizationId,
        ruleId,
        cardId,
        eventId: "event-1",
      },
      expect.any(String),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "automation.triggered" }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "automation.job_enqueued" }),
    );
  });

  it("skips disabled rules, invalid payloads, and failed enqueues", async () => {
    const disabled = setup(
      createRepository({ listMatching: vi.fn(async () => [rule({ enabled: false })]) }),
    );

    expect(
      await disabled.service.evaluateCardMoved({
        id: "event-1",
        name: "card.moved",
        occurredAt: now.toISOString(),
        organizationId: tenant.organizationId,
        actorId: userId,
        payload: { entityId: cardId, projectId, listId, fromListId: otherListId },
      }),
    ).toBe(0);

    const { service } = setup();
    expect(
      await service.evaluateCardMoved({
        id: "event-1",
        name: "card.moved",
        occurredAt: now.toISOString(),
        organizationId: tenant.organizationId,
        actorId: userId,
        payload: { entityId: cardId },
      }),
    ).toBe(0);

    const failing = setup();
    failing.queue.enqueue.mockResolvedValue(false);
    expect(
      await failing.service.evaluateCardMoved({
        id: "event-1",
        name: "card.moved",
        occurredAt: now.toISOString(),
        organizationId: tenant.organizationId,
        actorId: userId,
        payload: { entityId: cardId, projectId, listId, fromListId: otherListId },
      }),
    ).toBe(0);
  });

  it("executes assignee, label, and notification actions", async () => {
    const repository = createRepository({
      findById: vi.fn(async () =>
        rule({
          actions: [
            { type: "set_assignee", userId },
            { type: "add_label", labelId },
            { type: "send_notification", userId, title: "Hi", body: "There" },
          ],
        }),
      ),
    });
    const { service } = setup(repository);

    const result = await service.executeRun({
      organizationId: tenant.organizationId,
      ruleId,
      cardId,
      eventId: "event-1",
    });

    expect(result?.status).toBe("success");
    expect(repository.addAssignee).toHaveBeenCalledWith(tenant, cardId, userId);
    expect(repository.addLabel).toHaveBeenCalledWith(tenant, cardId, labelId);
    expect(repository.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ userId, title: "Hi", body: "There" }),
    );
  });

  it("records skipped and failed action results", async () => {
    const repository = createRepository({
      findById: vi.fn(async () =>
        rule({
          actions: [
            { type: "set_assignee", userId },
            { type: "remove_label", labelId },
            { type: "send_notification", userId },
          ],
        }),
      ),
      addAssignee: vi.fn(async () => false),
      removeLabel: vi.fn(async () => false),
      createNotification: vi.fn(async () => false),
      findActiveMember: vi.fn(async () => false),
    });
    const { service } = setup(repository);

    const result = await service.executeRun({
      organizationId: tenant.organizationId,
      ruleId,
      cardId,
      eventId: "event-1",
    });

    expect(result?.status).toBe("failed");
    expect(result?.actionsResult).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "set_assignee", status: "failed" }),
        expect.objectContaining({ type: "remove_label", status: "skipped" }),
        expect.objectContaining({ type: "send_notification", status: "failed" }),
      ]),
    );
  });

  it("fails labels that belong to another board and catches unexpected action errors", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => rule({ actions: [{ type: "add_label", labelId }] })),
      findLabel: vi.fn(async () => ({
        id: labelId,
        name: "Bug",
        boardId: otherListId,
        projectId,
      })),
    });
    const { service } = setup(repository);

    const result = await service.executeRun({
      organizationId: tenant.organizationId,
      ruleId,
      cardId,
      eventId: "event-1",
    });

    expect(result?.status).toBe("failed");

    const throwing = createRepository({
      findById: vi.fn(async () => rule({ actions: [{ type: "add_label", labelId }] })),
      addLabel: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    const throwingService = setup(throwing).service;
    const thrownResult = await throwingService.executeRun({
      organizationId: tenant.organizationId,
      ruleId,
      cardId,
      eventId: "event-1",
    });

    expect(thrownResult?.status).toBe("failed");
    expect(thrownResult?.error).toBe("The action could not be completed.");
  });

  it("is idempotent, skips disabled rules, and records missing cards", async () => {
    const existing = run();
    const repository = createRepository({ findRun: vi.fn(async () => existing) });
    const { service } = setup(repository);

    await expect(
      service.executeRun({
        organizationId: tenant.organizationId,
        ruleId,
        cardId,
        eventId: "event-1",
      }),
    ).resolves.toEqual(existing);
    expect(repository.createRun).not.toHaveBeenCalled();

    const disabled = setup(
      createRepository({ findById: vi.fn(async () => rule({ enabled: false })) }),
    );
    await expect(
      disabled.service.executeRun({
        organizationId: tenant.organizationId,
        ruleId,
        cardId,
        eventId: "event-1",
      }),
    ).resolves.toBeNull();

    const missing = setup(createRepository({ findCard: vi.fn(async () => null) }));
    const missingResult = await missing.service.executeRun({
      organizationId: tenant.organizationId,
      ruleId,
      cardId,
      eventId: "event-1",
    });
    expect(missingResult?.status).toBe("failed");

    const missingRule = setup(createRepository({ findById: vi.fn(async () => null) }));
    await expect(
      missingRule.service.executeRun({
        organizationId: tenant.organizationId,
        ruleId,
        cardId,
        eventId: "event-1",
      }),
    ).resolves.toBeNull();
  });

  it("derives a stable job id", () => {
    const job: AutomationJob = {
      organizationId: tenant.organizationId,
      ruleId,
      cardId,
      eventId: "event-1",
    };

    expect(jobIdFor(job)).toBe(jobIdFor(job));
    expect(jobIdFor(job)).toHaveLength(64);
  });
});
