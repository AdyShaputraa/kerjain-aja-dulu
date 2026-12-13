import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AccessTokenService } from "../src/lib/access-token";
import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

type Role = "owner" | "admin" | "member" | "viewer";

interface Actor {
  userId: string;
  email: string;
  token: string;
}

interface TenantFixture {
  organizationId: string;
  actors: Record<Role, Actor>;
}

interface ProjectFixture {
  projectId: string;
  boardId: string;
  listId: string;
}

describe.skipIf(!hasDatabase)("list and calendar views integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Views ${label} ${suffix}`,
        slug: `views-${label}-${suffix}`,
        allowedEmailDomains: [domain],
        defaultRole: "member",
      },
    });
    organizationIds.push(organization.id);

    const actors = {} as TenantFixture["actors"];

    for (const role of ["owner", "admin", "member", "viewer"] as const) {
      const email = `${label}-${role}-${suffix}@${domain}`;
      const user = await prisma.user.create({
        data: { email, name: `${label} ${role}`, emailVerifiedAt: new Date() },
      });

      await prisma.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role,
          status: "active",
        },
      });

      actors[role] = { userId: user.id, email, token: await accessTokens.sign(user.id) };
    }

    return { organizationId: organization.id, actors };
  }

  async function createProjectFixture(
    tenant: TenantFixture,
    label: string,
    key: string,
  ): Promise<ProjectFixture> {
    const project = await prisma.project.create({
      data: {
        organizationId: tenant.organizationId,
        name: `Project ${label}`,
        key,
        createdById: tenant.actors.owner.userId,
      },
    });
    const board = await prisma.board.create({
      data: {
        organizationId: tenant.organizationId,
        projectId: project.id,
        name: `Board ${label}`,
        createdById: tenant.actors.owner.userId,
      },
    });
    const list = await prisma.list.create({
      data: {
        organizationId: tenant.organizationId,
        boardId: board.id,
        name: "Todo",
        position: "i",
      },
    });

    return { projectId: project.id, boardId: board.id, listId: list.id };
  }

  function headers(tenant: TenantFixture, actor: Actor) {
    return {
      Authorization: `Bearer ${actor.token}`,
      "X-Organization-Id": tenant.organizationId,
    };
  }

  async function createCard(
    tenant: TenantFixture,
    listId: string,
    title: string,
    dueDate?: string,
  ) {
    const response = await request(app)
      .post(`/api/v1/lists/${listId}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title, ...(dueDate ? { dueDate } : {}) });

    expect(response.status).toBe(201);

    return response.body.card as { id: string };
  }

  async function createField(
    tenant: TenantFixture,
    projectId: string,
    input: Record<string, unknown>,
  ) {
    const response = await request(app)
      .post(`/api/v1/projects/${projectId}/custom-fields`)
      .set(headers(tenant, tenant.actors.admin))
      .send(input);

    expect(response.status).toBe(201);

    return response.body.customField as { id: string; key: string };
  }

  async function setField(
    tenant: TenantFixture,
    cardId: string,
    fieldId: string,
    value: string | number,
  ) {
    const response = await request(app)
      .put(`/api/v1/cards/${cardId}/custom-fields/${fieldId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value });

    expect(response.status).toBe(200);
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
    domain = `views-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("lists project cards with shared filters, sorting, and cursors", async () => {
    const tenant = await createTenant("list");
    const fixture = await createProjectFixture(tenant, "List", "VW1");
    const alpha = await createCard(tenant, fixture.listId, "Alpha", "2026-12-10T16:59:59.000Z");
    const beta = await createCard(tenant, fixture.listId, "Beta", "2027-01-05T16:59:59.000Z");
    await createCard(tenant, fixture.listId, "Delta", "2026-12-11T16:59:59.000Z");
    await createCard(tenant, fixture.listId, "Gamma");

    const assign = await request(app)
      .put(`/api/v1/cards/${alpha.id}/assignees`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ userIds: [tenant.actors.member.userId] });
    expect(assign.status).toBe(200);

    const labelResponse = await request(app)
      .post(`/api/v1/boards/${fixture.boardId}/labels`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Bug", color: "red" });
    expect(labelResponse.status).toBe(201);
    const labelId = labelResponse.body.label.id as string;

    await request(app)
      .post(`/api/v1/cards/${alpha.id}/labels/${labelId}`)
      .set(headers(tenant, tenant.actors.member));
    await request(app)
      .post(`/api/v1/cards/${beta.id}/labels/${labelId}`)
      .set(headers(tenant, tenant.actors.member));

    const priority = await createField(tenant, fixture.projectId, {
      name: "Priority",
      key: "priority",
      type: "select",
      options: ["Low", "High"],
    });
    const estimate = await createField(tenant, fixture.projectId, {
      name: "Estimate",
      key: "estimate",
      type: "number",
    });

    await setField(tenant, alpha.id, priority.id, "High");
    await setField(tenant, beta.id, priority.id, "Low");
    await setField(tenant, alpha.id, estimate.id, 5);

    const anonymous = await request(app).get(`/api/v1/projects/${fixture.projectId}/views/list`);
    expect(anonymous.status).toBe(401);

    const viewerList = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/list?sort=title&direction=asc`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(viewerList.status).toBe(200);
    expect(viewerList.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "Alpha",
      "Beta",
      "Delta",
      "Gamma",
    ]);
    expect(viewerList.body.total).toBe(4);

    const descending = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/list?sort=title&direction=desc`)
      .set(headers(tenant, tenant.actors.member));
    expect(descending.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "Gamma",
      "Delta",
      "Beta",
      "Alpha",
    ]);

    const byAssignee = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?assignee=${tenant.actors.member.userId}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byAssignee.status).toBe(200);
    expect(byAssignee.body.cards.map((card: { title: string }) => card.title)).toEqual(["Alpha"]);

    const byLabel = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?label=${labelId}&sort=title&direction=asc`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byLabel.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "Alpha",
      "Beta",
    ]);

    const byDueNone = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/list?due=none`)
      .set(headers(tenant, tenant.actors.member));
    expect(byDueNone.body.cards.map((card: { title: string }) => card.title)).toEqual(["Gamma"]);

    const byCustomSelect = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?custom=${encodeURIComponent('{"priority":"High"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byCustomSelect.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "Alpha",
    ]);

    const byCustomNumber = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?custom=${encodeURIComponent('{"estimate":"5"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byCustomNumber.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "Alpha",
    ]);

    const firstPage = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/list?sort=title&direction=asc&limit=2`)
      .set(headers(tenant, tenant.actors.member));
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.cards).toHaveLength(2);
    expect(firstPage.body.nextCursor).toEqual(expect.any(String));

    const secondPage = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?sort=title&direction=asc&limit=2&cursor=${encodeURIComponent(firstPage.body.nextCursor)}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(secondPage.body.cards.map((card: { title: string }) => card.title)).toEqual([
      "Delta",
      "Gamma",
    ]);
    expect(secondPage.body.nextCursor).toBeNull();

    const invalidSort = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/list?sort=priority`)
      .set(headers(tenant, tenant.actors.member));
    expect(invalidSort.status).toBe(400);
    expect(invalidSort.body).toMatchObject({ code: "VALIDATION_ERROR" });

    const invalidLabel = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?label=00000000-0000-4000-8000-000000000000`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(invalidLabel.status).toBe(400);
    expect(invalidLabel.body).toMatchObject({ code: "FILTER_LABEL_NOT_FOUND" });

    const invalidCustom = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/list?custom=${encodeURIComponent('{"estimate":"abc"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(invalidCustom.status).toBe(400);
    expect(invalidCustom.body).toMatchObject({ code: "FILTER_CUSTOM_FIELD_INVALID" });

    const invalidCursor = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/list?cursor=bad`)
      .set(headers(tenant, tenant.actors.member));
    expect(invalidCursor.status).toBe(400);
    expect(invalidCursor.body).toMatchObject({ code: "INVALID_CURSOR" });

    const metadata = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/filters`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(metadata.status).toBe(200);
    expect(metadata.body.members).toHaveLength(4);
    expect(metadata.body.labels.map((label: { name: string }) => label.name)).toContain("Bug");
    expect(metadata.body.customFields.map((field: { key: string }) => field.key)).toEqual([
      "priority",
      "estimate",
    ]);
  });

  it("queries calendar cards per timezone and validates ranges", async () => {
    const tenant = await createTenant("calendar");
    const fixture = await createProjectFixture(tenant, "Calendar", "VW2");
    const alpha = await createCard(tenant, fixture.listId, "Alpha", "2026-12-10T16:59:59.000Z");
    await createCard(tenant, fixture.listId, "December last minute", "2026-12-31T16:59:59.000Z");
    await createCard(tenant, fixture.listId, "January first minute", "2026-12-31T17:00:00.000Z");
    await createCard(tenant, fixture.listId, "Beyond", "2027-02-01T16:59:59.000Z");
    await createCard(tenant, fixture.listId, "No due date");

    await request(app)
      .put(`/api/v1/cards/${alpha.id}/assignees`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ userIds: [tenant.actors.member.userId] });

    const december = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/calendar?from=2026-12-01&to=2026-12-31&timezone=${encodeURIComponent("Asia/Jakarta")}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(december.status).toBe(200);
    expect(december.body.timezone).toBe("Asia/Jakarta");
    expect(december.body.days).toHaveLength(31);
    expect(december.body.days[9]).toMatchObject({
      date: "2026-12-10",
      cards: [expect.objectContaining({ title: "Alpha" })],
    });
    expect(december.body.days[30]).toMatchObject({
      date: "2026-12-31",
      cards: [expect.objectContaining({ title: "December last minute" })],
    });
    expect(
      december.body.days.flatMap((day: { cards: { title: string }[] }) =>
        day.cards.map((card) => card.title),
      ),
    ).not.toContain("January first minute");

    const january = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/calendar?from=2027-01-01&to=2027-01-31&timezone=${encodeURIComponent("Asia/Jakarta")}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(january.status).toBe(200);
    expect(january.body.days[0]).toMatchObject({
      date: "2027-01-01",
      cards: [expect.objectContaining({ title: "January first minute" })],
    });

    const utcDecember = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/calendar?from=2026-12-31&to=2026-12-31&timezone=UTC`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(utcDecember.body.days[0].cards.map((card: { title: string }) => card.title)).toEqual([
      "December last minute",
      "January first minute",
    ]);

    const byAssignee = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/calendar?from=2026-12-01&to=2026-12-31&timezone=UTC&assignee=${tenant.actors.member.userId}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byAssignee.body.days[9].cards).toHaveLength(1);
    expect(byAssignee.body.days.flatMap((day: { cards: unknown[] }) => day.cards)).toHaveLength(1);

    const invalidRange = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/calendar?from=2026-12-31&to=2026-12-01`)
      .set(headers(tenant, tenant.actors.member));
    expect(invalidRange.status).toBe(400);

    const tooLong = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/views/calendar?from=2026-01-01&to=2027-01-03`)
      .set(headers(tenant, tenant.actors.member));
    expect(tooLong.status).toBe(400);

    const invalidTimezone = await request(app)
      .get(
        `/api/v1/projects/${fixture.projectId}/views/calendar?from=2026-12-01&to=2026-12-31&timezone=Not/AZone`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(invalidTimezone.status).toBe(400);
  });

  it("returns 404 for another organization", async () => {
    const tenant = await createTenant("tenant-a");
    const foreign = await createTenant("tenant-b");
    const fixture = await createProjectFixture(tenant, "Tenant", "VW3");

    for (const path of [
      "views/list",
      "views/calendar?from=2026-12-01&to=2026-12-31",
      "views/filters",
    ]) {
      const response = await request(app)
        .get(`/api/v1/projects/${fixture.projectId}/${path}`)
        .set(headers(foreign, foreign.actors.owner));

      expect(response.status, path).toBe(404);
    }
  });
});
