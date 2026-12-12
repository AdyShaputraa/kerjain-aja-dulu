import { describe, expect, it, vi } from "vitest";

import { createProjectService, normalizeProjectKey } from "../src/modules/projects/project.service";

import type {
  ProjectRecord,
  ProjectServiceRepository,
  ProjectWithFavoriteRecord,
} from "../src/modules/projects/project.repository";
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

describe("project service", () => {
  it("normalizes project keys to trimmed uppercase", () => {
    expect(normalizeProjectKey("  web  ")).toBe("WEB");
    expect(normalizeProjectKey("app2")).toBe("APP2");
  });

  it("lists projects for every organization role", async () => {
    const repository = createRepository();
    const service = createProjectService({ repository });

    const result = await service.list(context("viewer"), { archived: false });

    expect(result).toHaveLength(1);
    expect(repository.list).toHaveBeenCalledWith(tenant, context().userId, { archived: false });
  });

  it("returns 404 when a project is missing or belongs to another tenant", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createProjectService({ repository });

    await expect(service.get(context(), project().id)).rejects.toMatchObject({ status: 404 });
  });

  it("creates a project with a normalized key and logs the event", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createProjectService({ repository, logger });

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
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "project.created",
        projectId: project().id,
        organizationId: tenant.organizationId,
        key: "WEB",
      }),
      expect.any(String),
    );
  });

  it("stores an empty description as null", async () => {
    const repository = createRepository();
    const service = createProjectService({ repository });

    await service.create(context(), { name: "Website", key: "WEB", description: "   " });

    expect(repository.create).toHaveBeenCalledWith(
      tenant,
      context().userId,
      expect.objectContaining({ description: null }),
    );
  });

  it("denies project creation to viewers", async () => {
    const repository = createRepository();
    const service = createProjectService({ repository });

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
    const service = createProjectService({ repository });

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
    const service = createProjectService({ repository });

    await expect(service.create(context(), { name: "Website", key: "WEB" })).rejects.toThrow(
      "database offline",
    );
  });

  it("updates fields, clears descriptions, and logs the event", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createProjectService({ repository, logger });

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
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "project.updated", fields: ["name", "key", "description"] }),
      expect.any(String),
    );
  });

  it("returns 404 when an update races with a deletion", async () => {
    const repository = createRepository({ update: vi.fn(async () => null) });
    const service = createProjectService({ repository });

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
    const service = createProjectService({ repository });

    await expect(service.update(context(), project().id, { key: "TAKEN" })).rejects.toMatchObject({
      status: 409,
      code: "PROJECT_KEY_TAKEN",
    });
  });

  it("denies updates to viewers", async () => {
    const repository = createRepository();
    const service = createProjectService({ repository });

    await expect(
      service.update(context("viewer"), project().id, { name: "Renamed" }),
    ).rejects.toMatchObject({ status: 403 });
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("archives, restores, and skips redundant archive updates", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const archivedAt = new Date("2026-02-01T00:00:00Z");
    const service = createProjectService({ repository, logger, now: () => archivedAt });

    const archived = await service.archive(context(), project().id, true);

    expect(repository.setArchived).toHaveBeenCalledWith(
      tenant,
      project().id,
      context().userId,
      archivedAt,
    );
    expect(archived.archivedAt).toEqual(archivedAt);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "project.archived", archived: true }),
      expect.any(String),
    );

    vi.mocked(repository.findById).mockResolvedValue(project({ archivedAt }));

    const repeated = await service.archive(context(), project().id, true);

    expect(repeated.isFavorite).toBe(false);
    expect(repository.setArchived).toHaveBeenCalledTimes(1);

    const restored = await service.archive(context(), project().id, false);

    expect(restored).not.toBeNull();
    expect(repository.setArchived).toHaveBeenLastCalledWith(
      tenant,
      project().id,
      context().userId,
      null,
    );
  });

  it("returns 404 when archiving a missing project", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createProjectService({ repository });

    await expect(service.archive(context(), project().id, true)).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.setArchived).not.toHaveBeenCalled();
  });

  it("lets viewers favorite a project and logs the change", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createProjectService({ repository, logger });

    const favorited = await service.favorite(context("viewer"), project().id, { favorite: true });

    expect(repository.setFavorite).toHaveBeenCalledWith(
      tenant,
      project().id,
      context().userId,
      true,
    );
    expect(favorited.isFavorite).toBe(true);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "project.favorited", favorite: true }),
      expect.any(String),
    );
  });

  it("skips favorite writes that do not change the state", async () => {
    const repository = createRepository();
    const service = createProjectService({ repository });

    const favorited = await service.favorite(context(), project().id, { favorite: false });

    expect(favorited.isFavorite).toBe(false);
    expect(repository.setFavorite).not.toHaveBeenCalled();
  });

  it("only lets admins and owners delete a project", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createProjectService({ repository, logger });

    await expect(service.remove(context(), project().id)).rejects.toMatchObject({ status: 403 });
    expect(repository.softDelete).not.toHaveBeenCalled();

    await service.remove(context("admin"), project().id);

    expect(repository.softDelete).toHaveBeenCalledWith(tenant, project().id);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "project.deleted" }),
      expect.any(String),
    );
  });

  it("returns 404 when a delete loses the tenant race", async () => {
    const repository = createRepository({ softDelete: vi.fn(async () => false) });
    const service = createProjectService({ repository });

    await expect(service.remove(context("admin"), project().id)).rejects.toMatchObject({
      status: 404,
    });
  });
});
