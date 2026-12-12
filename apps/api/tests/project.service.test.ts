import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createProjectService, normalizeProjectKey } from "../src/modules/projects/project.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  ProjectRecord,
  ProjectServiceRepository,
  ProjectWithFavoriteRecord,
} from "../src/modules/projects/project.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function project(overrides: Partial<ProjectWithFavoriteRecord> = {}): ProjectWithFavoriteRecord {
  return {
    id: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    name: "Website",
    key: "WEB",
    description: "Public site",
    archivedAt: null,
    isFavorite: false,
    createdById: context().userId,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function createRepository(
  overrides: Partial<ProjectServiceRepository> = {},
): ProjectServiceRepository {
  return {
    list: vi.fn(async () => [project()]),
    findById: vi.fn(async () => project()),
    create: vi.fn(
      async (_tenant, userId, input) =>
        ({
          ...project(),
          ...input,
          createdById: userId,
          isFavorite: undefined,
        }) as unknown as ProjectRecord,
    ),
    update: vi.fn(async (_tenant, _projectId, _userId, input) => ({
      ...project(),
      ...input,
    })),
    setArchived: vi.fn(async (_tenant, _projectId, _userId, archivedAt) => project({ archivedAt })),
    setFavorite: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => true),
    ...overrides,
  };
}

function createAuthorizer(): ProjectAuthorizer {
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

function createEvents(): DomainEventPublisher {
  return { publish: vi.fn() };
}

function setup(
  repository: ProjectServiceRepository,
  overrides: {
    authorizer?: ProjectAuthorizer;
    events?: DomainEventPublisher;
    now?: () => Date;
  } = {},
) {
  const authorizer = overrides.authorizer ?? createAuthorizer();
  const events = overrides.events ?? createEvents();
  const service = createProjectService({
    repository,
    authorizer,
    events,
    ...(overrides.now ? { now: overrides.now } : {}),
  });

  return { service, authorizer, events };
}

describe("project service", () => {
  it("normalizes project keys to trimmed uppercase", () => {
    expect(normalizeProjectKey("  web  ")).toBe("WEB");
    expect(normalizeProjectKey("app2")).toBe("APP2");
  });

  it("lists projects for every organization role", async () => {
    const repository = createRepository();
    const { service } = setup(repository);

    const result = await service.list(context("viewer"), { archived: false });

    expect(result).toHaveLength(1);
    expect(repository.list).toHaveBeenCalledWith(tenant, context().userId, { archived: false });
  });

  it("returns 404 when a project is missing or belongs to another tenant", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const { service } = setup(repository);

    await expect(service.get(context(), project().id)).rejects.toMatchObject({ status: 404 });
  });

  it("publishes a project created event with a minimal payload", async () => {
    const repository = createRepository();
    const { service, events } = setup(repository);

    const created = await service.create(context(), {
      name: "Website",
      key: " web ",
      description: "  Public site  ",
    });

    expect(repository.create).toHaveBeenCalledWith(tenant, context().userId, {
      name: "Website",
      key: "WEB",
      description: "Public site",
    });
    expect(created.isFavorite).toBe(false);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "project.created",
        organizationId: tenant.organizationId,
        actorId: context().userId,
        payload: expect.objectContaining({
          entityId: project().id,
          key: "WEB",
        }),
      }),
    );
  });

  it("stores an empty description as null", async () => {
    const repository = createRepository();
    const { service } = setup(repository);

    await service.create(context(), { name: "Website", key: "WEB", description: "   " });

    expect(repository.create).toHaveBeenCalledWith(
      tenant,
      context().userId,
      expect.objectContaining({ description: null }),
    );
  });

  it("denies project creation to viewers", async () => {
    const repository = createRepository();
    const { service } = setup(repository);

    await expect(
      service.create(context("viewer"), { name: "Website", key: "WEB" }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("maps duplicate keys to a 409 problem", async () => {
    const repository = createRepository({
      create: vi.fn(async () => {
        throw Object.assign(new Error("unique constraint"), { code: "P2002" });
      }),
    });
    const { service } = setup(repository);

    await expect(service.create(context(), { name: "Website", key: "WEB" })).rejects.toMatchObject({
      status: 409,
      code: "PROJECT_KEY_TAKEN",
      errors: [{ path: "key" }],
    });
  });

  it("rethrows unexpected create errors", async () => {
    const repository = createRepository({
      create: vi.fn(async () => {
        throw new Error("database offline");
      }),
    });
    const { service } = setup(repository);

    await expect(service.create(context(), { name: "Website", key: "WEB" })).rejects.toThrow(
      "database offline",
    );
  });

  it("updates fields, clears descriptions, and publishes the event", async () => {
    const repository = createRepository();
    const { service, events } = setup(repository);

    const updated = await service.update(context(), project().id, {
      name: "Website Baru",
      key: " web2 ",
      description: "   ",
    });

    expect(repository.update).toHaveBeenCalledWith(tenant, project().id, context().userId, {
      name: "Website Baru",
      key: "WEB2",
      description: null,
    });
    expect(updated.name).toBe("Website Baru");
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "project.updated",
        payload: expect.objectContaining({ fields: ["name", "key", "description"] }),
      }),
    );
  });

  it("returns 404 when an update races with a deletion", async () => {
    const repository = createRepository({ update: vi.fn(async () => null) });
    const { service } = setup(repository);

    await expect(
      service.update(context(), project().id, { name: "Renamed" }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("maps duplicate keys during update to a 409 problem", async () => {
    const repository = createRepository({
      update: vi.fn(async () => {
        throw Object.assign(new Error("unique constraint"), { code: "P2002" });
      }),
    });
    const { service } = setup(repository);

    await expect(service.update(context(), project().id, { key: "TAKEN" })).rejects.toMatchObject({
      status: 409,
      code: "PROJECT_KEY_TAKEN",
    });
  });

  it("denies updates and archives to viewers", async () => {
    const repository = createRepository();
    const { service } = setup(repository);

    await expect(
      service.update(context("viewer"), project().id, { name: "Renamed" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(service.archive(context("viewer"), project().id, true)).rejects.toMatchObject({
      status: 403,
    });
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.setArchived).not.toHaveBeenCalled();
  });

  it("archives, restores, and skips redundant archive updates", async () => {
    const repository = createRepository();
    const archivedAt = new Date("2026-02-01T00:00:00Z");
    const events = createEvents();
    const { service } = setup(repository, { events, now: () => archivedAt });

    const archived = await service.archive(context(), project().id, true);

    expect(repository.setArchived).toHaveBeenCalledWith(
      tenant,
      project().id,
      context().userId,
      archivedAt,
    );
    expect(archived.archivedAt).toEqual(archivedAt);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "project.archived",
        payload: expect.objectContaining({ archived: true }),
      }),
    );

    vi.mocked(repository.findById).mockResolvedValue(project({ archivedAt }));

    const repeated = await service.archive(context(), project().id, true);

    expect(repeated.isFavorite).toBe(false);
    expect(repository.setArchived).toHaveBeenCalledTimes(1);

    await service.archive(context(), project().id, false);

    expect(repository.setArchived).toHaveBeenLastCalledWith(
      tenant,
      project().id,
      context().userId,
      null,
    );
  });

  it("returns 404 when archiving a missing project", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const { service } = setup(repository);

    await expect(service.archive(context(), project().id, true)).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.setArchived).not.toHaveBeenCalled();
  });

  it("lets viewers favorite a project and publishes the change", async () => {
    const repository = createRepository();
    const events = createEvents();
    const { service } = setup(repository, { events });

    const favorited = await service.favorite(context("viewer"), project().id, { favorite: true });

    expect(repository.setFavorite).toHaveBeenCalledWith(
      tenant,
      project().id,
      context().userId,
      true,
    );
    expect(favorited.isFavorite).toBe(true);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "project.favorited",
        payload: expect.objectContaining({ favorite: true }),
      }),
    );
  });

  it("skips favorite writes that do not change the state", async () => {
    const repository = createRepository();
    const { service, events } = setup(repository);

    const favorited = await service.favorite(context(), project().id, { favorite: false });

    expect(favorited.isFavorite).toBe(false);
    expect(repository.setFavorite).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });

  it("only lets admins and owners delete a project", async () => {
    const repository = createRepository();
    const events = createEvents();
    const { service } = setup(repository, { events });

    await expect(service.remove(context(), project().id)).rejects.toMatchObject({ status: 403 });
    expect(repository.softDelete).not.toHaveBeenCalled();

    await service.remove(context("admin"), project().id);

    expect(repository.softDelete).toHaveBeenCalledWith(tenant, project().id);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "project.deleted" }),
    );
  });

  it("returns 404 when a delete loses the tenant race", async () => {
    const repository = createRepository({ softDelete: vi.fn(async () => false) });
    const { service } = setup(repository);

    await expect(service.remove(context("admin"), project().id)).rejects.toMatchObject({
      status: 404,
    });
  });
});
