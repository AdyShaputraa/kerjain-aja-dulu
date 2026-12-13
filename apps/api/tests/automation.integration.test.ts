import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { automationServiceRepository } from "../src/modules/automation/automation.repository";
import { createAutomationService } from "../src/modules/automation/automation.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { AccessTokenService } from "../src/lib/access-token";
import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  AutomationJob,
  AutomationService,
} from "../src/modules/automation/automation.service";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);
type Role = "owner" | "admin" | "member" | "viewer";

interface Actor {
  userId: string;
  token: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<Role, Actor>;
}

describe.skipIf(!hasDatabase)("automation integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Automation ${label} ${suffix}`,
        slug: `automation-${label}-${suffix}`,
        allowedEmailDomains: [domain],
      },
    });

    organizationIds.push(organization.id);

    const actors = {} as TenantFixture["actors"];

    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      const user = await prisma.user.create({
        data: {
          email: `automation-${label}-${role}-${suffix}@${domain}`,
          name: `${label} ${role}`,
          emailVerifiedAt: new Date(),
        },
      });

      await prisma.membership.create({
        data: { organizationId: organization.id, userId: user.id, role, status: "active" },
      });
      actors[role] = { userId: user.id, token: await accessTokens.sign(user.id) };
    }

    return { organizationId: organization.id, actors };
  }

  function headers(tenant: TenantFixture, actor: Actor) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
  }

  function authorizer(): ProjectAuthorizer {
    return {
      resolve: vi.fn(async (actor, projectId) => ({
        projectId,
        effective: { role: actor.role, source: "organization" as const },
      })),
      authorize: vi.fn(async (actor, projectId, action: RbacAction) => {
        if (!can(actor.role, action)) {
          throw new AppError(403, "Forbidden", "No permission.", { code: "FORBIDDEN" });
        }

        return { projectId, effective: { role: actor.role, source: "organization" as const } };
      }),
    };
  }

  beforeAll(async () => {
    const [{ createApp }, { prisma: client }, { createAccessTokenService }] = await Promise.all([
      import("../src/app"),
      import("../src/lib/prisma"),
      import("../src/lib/access-token"),
    ]);

    prisma = client;
    app = createApp({ rateLimiters: false });
    accessTokens = createAccessTokenService({
      secret: process.env["JWT_ACCESS_SECRET"] ?? "test-access-secret-at-least-32-characters",
    });
    suffix = `${Date.now()}`;
    domain = `automation-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("manages rules, executes actions, and exposes run logs", async () => {
    const tenant = await createTenant("flow");
    const owner = tenant.actors.owner;
    const project = await prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: "Automation project",
        key: `AUT${suffix.slice(-5)}`,
        createdById: owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: "Board",
        createdById: owner.userId,
      },
    });
    const todo = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Todo",
        position: "i",
      },
    });
    const done = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Done",
        position: "j",
      },
    });
    const label = await prisma.label.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Reviewed",
        color: "green",
      },
    });
    const card = await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: todo.id,
        title: "Move me",
        position: "i",
        createdById: owner.userId,
      },
    });
    const memberUserId = tenant.actors.member.userId;

    const denied = await request(app)
      .post(`/api/v1/projects/${project.id}/automation-rules`)
      .set(headers(tenant, tenant.actors.member))
      .send({
        name: "Denied",
        triggerConfig: { toListId: done.id },
        actions: [{ type: "set_assignee", userId: memberUserId }],
      });
    expect(denied.status).toBe(403);

    const invalidAction = await request(app)
      .post(`/api/v1/projects/${project.id}/automation-rules`)
      .set(headers(tenant, owner))
      .send({
        name: "Invalid",
        triggerConfig: { toListId: done.id },
        actions: [{ type: "create_card" }],
      });
    expect(invalidAction.status).toBe(400);
    expect(invalidAction.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: expect.stringContaining("actions") }),
      ]),
    );

    const created = await request(app)
      .post(`/api/v1/projects/${project.id}/automation-rules`)
      .set(headers(tenant, owner))
      .send({
        name: "Review on done",
        triggerConfig: { toListId: done.id, fromListId: todo.id },
        actions: [
          { type: "set_assignee", userId: memberUserId },
          { type: "add_label", labelId: label.id },
          { type: "send_notification", userId: memberUserId, title: "Card done", body: "Reviewed" },
        ],
      });
    expect(created.status).toBe(201);
    const ruleId = created.body.rule.id as string;
    expect(created.body.rule.enabled).toBe(true);

    const list = await request(app)
      .get(`/api/v1/projects/${project.id}/automation-rules`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(list.status).toBe(200);
    expect(list.body.rules).toHaveLength(1);

    const disabled = await request(app)
      .patch(`/api/v1/automation-rules/${ruleId}`)
      .set(headers(tenant, owner))
      .send({ enabled: false });
    expect(disabled.status).toBe(200);
    expect(disabled.body.rule.enabled).toBe(false);

    const enabled = await request(app)
      .patch(`/api/v1/automation-rules/${ruleId}`)
      .set(headers(tenant, owner))
      .send({ enabled: true });
    expect(enabled.status).toBe(200);

    const events: DomainEventPublisher = { publish: vi.fn() };
    const holder: { current?: AutomationService } = {};
    const queue = {
      enqueue: vi.fn(async (job: AutomationJob) => {
        await holder.current?.executeRun(job);

        return true;
      }),
    };
    const service = createAutomationService({
      repository: automationServiceRepository,
      authorizer: authorizer(),
      events,
      queue,
    });

    holder.current = service;

    const enqueued = await service.evaluateCardMoved({
      id: `event-${suffix}`,
      name: "card.moved",
      occurredAt: new Date().toISOString(),
      organizationId: tenant.organizationId,
      actorId: owner.userId,
      payload: {
        entityId: card.id,
        projectId: project.id,
        listId: done.id,
        fromListId: todo.id,
      },
    });
    expect(enqueued).toBe(1);

    const assignee = await prisma.cardAssignee.findFirst({
      where: { cardId: card.id, userId: memberUserId },
    });
    expect(assignee).not.toBeNull();
    expect(
      await prisma.cardLabel.findFirst({ where: { cardId: card.id, labelId: label.id } }),
    ).not.toBeNull();
    expect(
      await prisma.notification.findFirst({
        where: { userId: memberUserId, title: "Card done" },
      }),
    ).not.toBeNull();

    const runs = await request(app)
      .get(`/api/v1/automation-rules/${ruleId}/runs`)
      .set(headers(tenant, owner));
    expect(runs.status).toBe(200);
    expect(runs.body.runs).toHaveLength(1);
    expect(runs.body.runs[0]).toMatchObject({
      ruleId,
      cardId: card.id,
      status: "success",
    });
    expect(runs.body.runs[0].actionsResult).toHaveLength(3);

    const viewerRuns = await request(app)
      .get(`/api/v1/automation-rules/${ruleId}/runs`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(viewerRuns.status).toBe(403);

    const otherTenant = await createTenant("other");
    const crossTenant = await request(app)
      .patch(`/api/v1/automation-rules/${ruleId}`)
      .set(headers(otherTenant, otherTenant.actors.owner))
      .send({ enabled: false });
    expect(crossTenant.status).toBe(404);

    const removed = await request(app)
      .delete(`/api/v1/automation-rules/${ruleId}`)
      .set(headers(tenant, owner));
    expect(removed.status).toBe(204);

    const after = await request(app)
      .get(`/api/v1/projects/${project.id}/automation-rules`)
      .set(headers(tenant, owner));
    expect(after.body.rules).toHaveLength(0);
  });

  it("does not enqueue disabled rules", async () => {
    const tenant = await createTenant("disabled");
    const owner = tenant.actors.owner;
    const project = await prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: "Disabled project",
        key: `DIS${suffix.slice(-5)}`,
        createdById: owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: "Board",
        createdById: owner.userId,
      },
    });
    const list = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Done",
        position: "i",
      },
    });
    await prisma.automationRule.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: "Disabled",
        triggerConfig: { toListId: list.id },
        actions: [{ type: "set_assignee", userId: owner.userId }],
        enabled: false,
        createdById: owner.userId,
      },
    });
    const queue = { enqueue: vi.fn(async () => true) };
    const service = createAutomationService({
      repository: automationServiceRepository,
      authorizer: authorizer(),
      queue,
    });
    const card = await prisma.card.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        listId: list.id,
        title: "Card",
        position: "i",
        createdById: owner.userId,
      },
    });

    await expect(
      service.evaluateCardMoved({
        id: `event-disabled-${suffix}`,
        name: "card.moved",
        occurredAt: new Date().toISOString(),
        organizationId: tenant.organizationId,
        actorId: owner.userId,
        payload: {
          entityId: card.id,
          projectId: project.id,
          listId: list.id,
          fromListId: list.id,
        },
      }),
    ).resolves.toBe(0);
    expect(queue.enqueue).not.toHaveBeenCalled();
  });
});
