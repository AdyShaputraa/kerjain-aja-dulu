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

describe.skipIf(!hasDatabase)("custom fields integration", () => {
  let app: Express;
  let prisma: PrismaClient;
  let accessTokens: AccessTokenService;
  let suffix: string;
  let domain: string;
  const organizationIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const organization = await prisma.organization.create({
      data: {
        name: `Custom fields ${label} ${suffix}`,
        slug: `custom-fields-${label}-${suffix}`,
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

  async function createCard(tenant: TenantFixture, listId: string, title: string) {
    const response = await request(app)
      .post(`/api/v1/lists/${listId}/cards`)
      .set(headers(tenant, tenant.actors.member))
      .send({ title });

    expect(response.status).toBe(201);

    return response.body.card as { id: string };
  }

  async function createField(
    tenant: TenantFixture,
    projectId: string,
    input: Record<string, unknown>,
  ) {
    return request(app)
      .post(`/api/v1/projects/${projectId}/custom-fields`)
      .set(headers(tenant, tenant.actors.admin))
      .send(input);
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
    domain = `custom-fields-${suffix}.test`;
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await prisma.$disconnect();
  });

  it("manages definitions, typed values, permissions, and board filters", async () => {
    const tenant = await createTenant("flow");
    const fixture = await createProjectFixture(tenant, "Flow", "CUS1");
    const card = await createCard(tenant, fixture.listId, "Filterable card");
    const otherCard = await createCard(tenant, fixture.listId, "Other card");

    const anonymous = await request(app).get(`/api/v1/projects/${fixture.projectId}/custom-fields`);
    expect(anonymous.status).toBe(401);

    const memberCreate = await request(app)
      .post(`/api/v1/projects/${fixture.projectId}/custom-fields`)
      .set(headers(tenant, tenant.actors.member))
      .send({ name: "Priority", key: "priority", type: "select", options: ["Low", "High"] });
    expect(memberCreate.status).toBe(403);

    const invalidType = await createField(tenant, fixture.projectId, {
      name: "Priority",
      key: "priority",
      type: "formula",
    });
    expect(invalidType.status).toBe(400);

    const missingOptions = await createField(tenant, fixture.projectId, {
      name: "Priority",
      key: "priority",
      type: "select",
      options: [],
    });
    expect(missingOptions.status).toBe(400);
    expect(missingOptions.body).toMatchObject({
      title: "Validation Error",
      errors: [expect.objectContaining({ path: "options" })],
    });

    const duplicateOptions = await createField(tenant, fixture.projectId, {
      name: "Priority",
      key: "priority",
      type: "select",
      options: ["High", "high"],
    });
    expect(duplicateOptions.status).toBe(400);
    expect(duplicateOptions.body).toMatchObject({ code: "VALIDATION_ERROR" });

    const priorityResponse = await createField(tenant, fixture.projectId, {
      name: "Priority",
      key: "Priority",
      type: "select",
      options: ["Low", "High"],
    });
    expect(priorityResponse.status).toBe(201);
    expect(priorityResponse.body.customField).toMatchObject({
      key: "priority",
      type: "select",
      options: ["Low", "High"],
    });
    const priorityId = priorityResponse.body.customField.id as string;

    const estimateResponse = await createField(tenant, fixture.projectId, {
      name: "Estimate",
      key: "estimate",
      type: "number",
    });
    expect(estimateResponse.status).toBe(201);
    const estimateId = estimateResponse.body.customField.id as string;

    const launchResponse = await createField(tenant, fixture.projectId, {
      name: "Launch date",
      key: "launch",
      type: "date",
    });
    expect(launchResponse.status).toBe(201);
    const launchId = launchResponse.body.customField.id as string;

    const notesResponse = await createField(tenant, fixture.projectId, {
      name: "Notes",
      key: "notes",
      type: "text",
    });
    expect(notesResponse.status).toBe(201);
    const notesId = notesResponse.body.customField.id as string;

    const duplicateKey = await createField(tenant, fixture.projectId, {
      name: "Priority copy",
      key: "priority",
      type: "text",
    });
    expect(duplicateKey.status).toBe(409);
    expect(duplicateKey.body).toMatchObject({ code: "CUSTOM_FIELD_KEY_TAKEN" });

    const viewerList = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/custom-fields`)
      .set(headers(tenant, tenant.actors.viewer));
    expect(viewerList.status).toBe(200);
    expect(viewerList.body.customFields).toHaveLength(4);

    const viewerWrite = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.viewer))
      .send({ value: "High" });
    expect(viewerWrite.status).toBe(403);

    const priority = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: "High" });
    expect(priority.status).toBe(200);
    expect(priority.body.customField).toMatchObject({ id: priorityId, value: "High" });

    const estimate = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${estimateId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: 5 });
    expect(estimate.status).toBe(200);
    expect(estimate.body.customField.value).toBe(5);

    const launch = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${launchId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: "2026-12-31" });
    expect(launch.status).toBe(200);

    const notes = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${notesId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: "Urgent migration" });
    expect(notes.status).toBe(200);

    const invalidNumber = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${estimateId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: "five" });
    expect(invalidNumber.status).toBe(400);
    expect(invalidNumber.body).toMatchObject({ code: "CUSTOM_FIELD_VALUE_INVALID" });

    const invalidOption = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: "Urgent" });
    expect(invalidOption.status).toBe(400);

    const detail = await request(app)
      .get(`/api/v1/cards/${card.id}`)
      .set(headers(tenant, tenant.actors.member));
    expect(detail.status).toBe(200);
    expect(detail.body.card.customFields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: priorityId, key: "priority", value: "High" }),
        expect.objectContaining({ id: estimateId, key: "estimate", value: 5 }),
        expect.objectContaining({ id: launchId, key: "launch", value: "2026-12-31" }),
        expect.objectContaining({ id: notesId, key: "notes", value: "Urgent migration" }),
      ]),
    );

    await request(app)
      .put(`/api/v1/cards/${otherCard.id}/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: "Low" });

    const bySelect = await request(app)
      .get(
        `/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"priority":"High"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(bySelect.status).toBe(200);
    expect(bySelect.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([
      card.id,
    ]);

    const byNumber = await request(app)
      .get(
        `/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"estimate":"5"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byNumber.status).toBe(200);
    expect(byNumber.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([
      card.id,
    ]);

    const byText = await request(app)
      .get(
        `/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"notes":"urgent"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byText.status).toBe(200);
    expect(byText.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([card.id]);

    const byDate = await request(app)
      .get(
        `/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"launch":"2026-12-31"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(byDate.status).toBe(200);
    expect(byDate.body.snapshot.cards.map((entry: { id: string }) => entry.id)).toEqual([card.id]);

    const noMatch = await request(app)
      .get(
        `/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"priority":"Low","estimate":"5"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(noMatch.status).toBe(200);
    expect(noMatch.body.snapshot.cards).toEqual([]);

    const invalidFilter = await request(app)
      .get(
        `/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"estimate":"abc"}')}`,
      )
      .set(headers(tenant, tenant.actors.member));
    expect(invalidFilter.status).toBe(400);
    expect(invalidFilter.body).toMatchObject({ code: "FILTER_CUSTOM_FIELD_INVALID" });

    const staleFilter = await request(app)
      .get(`/api/v1/boards/${fixture.boardId}/snapshot?cf=${encodeURIComponent('{"removed":"x"}')}`)
      .set(headers(tenant, tenant.actors.member));
    expect(staleFilter.status).toBe(200);
    expect(staleFilter.body.snapshot.cards).toHaveLength(2);

    const typeLocked = await request(app)
      .patch(`/api/v1/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ type: "text" });
    expect(typeLocked.status).toBe(409);
    expect(typeLocked.body).toMatchObject({ code: "CUSTOM_FIELD_TYPE_LOCKED" });

    const optionInUse = await request(app)
      .patch(`/api/v1/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ options: ["Low"] });
    expect(optionInUse.status).toBe(409);
    expect(optionInUse.body).toMatchObject({ code: "CUSTOM_FIELD_OPTION_IN_USE" });

    const requiredUpdate = await request(app)
      .patch(`/api/v1/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.admin))
      .send({ required: true });
    expect(requiredUpdate.status).toBe(200);

    const requiredClear = await request(app)
      .delete(`/api/v1/cards/${card.id}/custom-fields/${priorityId}`)
      .set(headers(tenant, tenant.actors.member));
    expect(requiredClear.status).toBe(400);
    expect(requiredClear.body).toMatchObject({ code: "CUSTOM_FIELD_REQUIRED" });

    const deletedField = await request(app)
      .delete(`/api/v1/custom-fields/${notesId}`)
      .set(headers(tenant, tenant.actors.admin));
    expect(deletedField.status).toBe(204);

    const detailAfterDelete = await request(app)
      .get(`/api/v1/cards/${card.id}`)
      .set(headers(tenant, tenant.actors.member));
    expect(
      detailAfterDelete.body.card.customFields.map((field: { id: string }) => field.id),
    ).not.toContain(notesId);

    const deletedValue = await request(app)
      .put(`/api/v1/cards/${otherCard.id}/custom-fields/${estimateId}`)
      .set(headers(tenant, tenant.actors.member))
      .send({ value: 8 });
    expect(deletedValue.status).toBe(200);

    const clearedValue = await request(app)
      .delete(`/api/v1/cards/${otherCard.id}/custom-fields/${estimateId}`)
      .set(headers(tenant, tenant.actors.member));
    expect(clearedValue.status).toBe(204);
  });

  it("rejects access from another organization", async () => {
    const tenant = await createTenant("tenant-a");
    const foreign = await createTenant("tenant-b");
    const fixture = await createProjectFixture(tenant, "Tenant", "CUS2");
    const field = await createField(tenant, fixture.projectId, {
      name: "Priority",
      key: "priority",
      type: "text",
    });
    const fieldId = field.body.customField.id as string;
    const card = await createCard(tenant, fixture.listId, "Tenant card");

    const list = await request(app)
      .get(`/api/v1/projects/${fixture.projectId}/custom-fields`)
      .set(headers(foreign, foreign.actors.owner));
    expect(list.status).toBe(404);

    const write = await request(app)
      .put(`/api/v1/cards/${card.id}/custom-fields/${fieldId}`)
      .set(headers(foreign, foreign.actors.owner))
      .send({ value: "High" });
    expect(write.status).toBe(404);

    const remove = await request(app)
      .delete(`/api/v1/custom-fields/${fieldId}`)
      .set(headers(foreign, foreign.actors.owner));
    expect(remove.status).toBe(404);
  });
});
