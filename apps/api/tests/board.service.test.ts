import { describe, expect, it, vi } from "vitest";

import { createBoardService } from "../src/modules/boards/board.service";

import type {
  BoardRecord,
  BoardServiceRepository,
  BoardWithFavoriteRecord,
} from "../src/modules/boards/board.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    membershipId: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function board(overrides: Partial<BoardWithFavoriteRecord> = {}): BoardWithFavoriteRecord {
  return {
    id: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    projectId,
    name: "Roadmap",
    description: "Quarterly plan",
    backgroundPreset: "ocean",
    archivedAt: null,
    isFavorite: false,
    createdById: context().userId,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

function createRepository(overrides: Partial<BoardServiceRepository> = {}): BoardServiceRepository {
  return {
    findProject: vi.fn(async () => ({ id: projectId })),
    list: vi.fn(async () => [board()]),
    findById: vi.fn(async () => board()),
    create: vi.fn(
      async (_tenant, project, userId, input) =>
        ({
          ...board(),
          ...input,
          projectId: project,
          createdById: userId,
          isFavorite: undefined,
        }) as unknown as BoardRecord,
    ),
    update: vi.fn(async (_tenant, _boardId, _userId, input) => ({ ...board(), ...input })),
    setArchived: vi.fn(async (_tenant, _boardId, _userId, archivedAt) => board({ archivedAt })),
    setFavorite: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => true),
    ...overrides,
  };
}

describe("board service", () => {
  it("lists boards for viewers after checking the project", async () => {
    const repository = createRepository();
    const service = createBoardService({ repository });

    const result = await service.list(context("viewer"), projectId, { archived: false });

    expect(result).toHaveLength(1);
    expect(repository.findProject).toHaveBeenCalledWith(tenant, projectId);
    expect(repository.list).toHaveBeenCalledWith(tenant, projectId, context().userId, {
      archived: false,
    });
  });

  it("returns 404 for a project outside the tenant", async () => {
    const repository = createRepository({ findProject: vi.fn(async () => null) });
    const service = createBoardService({ repository });

    await expect(service.list(context(), projectId, { archived: false })).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.list).not.toHaveBeenCalled();
  });

  it("returns 404 for a missing board", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createBoardService({ repository });

    await expect(service.get(context(), board().id)).rejects.toMatchObject({ status: 404 });
  });

  it("creates a board with a preset and logs the event", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createBoardService({ repository, logger });

    const created = await service.create(context(), projectId, {
      name: "Roadmap",
      description: "  Quarterly plan  ",
      backgroundPreset: "sunset",
    });

    expect(repository.create).toHaveBeenCalledWith(tenant, projectId, context().userId, {
      name: "Roadmap",
      description: "Quarterly plan",
      backgroundPreset: "sunset",
    });
    expect(created.isFavorite).toBe(false);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "board.created",
        projectId,
        boardId: board().id,
        backgroundPreset: "sunset",
      }),
      expect.any(String),
    );
  });

  it("stores an empty description as null", async () => {
    const repository = createRepository();
    const service = createBoardService({ repository });

    await service.create(context(), projectId, {
      name: "Roadmap",
      description: "   ",
      backgroundPreset: "ocean",
    });

    expect(repository.create).toHaveBeenCalledWith(
      tenant,
      projectId,
      context().userId,
      expect.objectContaining({ description: null }),
    );
  });

  it("denies board creation to viewers", async () => {
    const repository = createRepository();
    const service = createBoardService({ repository });

    await expect(
      service.create(context("viewer"), projectId, {
        name: "Roadmap",
        backgroundPreset: "ocean",
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("updates fields and logs the event", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createBoardService({ repository, logger });

    const updated = await service.update(context(), board().id, {
      name: "Roadmap Baru",
      description: "",
      backgroundPreset: "forest",
    });

    expect(repository.update).toHaveBeenCalledWith(tenant, board().id, context().userId, {
      name: "Roadmap Baru",
      description: null,
      backgroundPreset: "forest",
    });
    expect(updated.name).toBe("Roadmap Baru");
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "board.updated",
        fields: ["name", "description", "backgroundPreset"],
      }),
      expect.any(String),
    );
  });

  it("denies updates to viewers and returns 404 on races", async () => {
    const repository = createRepository({ update: vi.fn(async () => null) });
    const service = createBoardService({ repository });

    await expect(
      service.update(context("viewer"), board().id, { name: "Nope" }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(service.update(context(), board().id, { name: "Renamed" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("archives, restores, and skips redundant archive updates", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const archivedAt = new Date("2026-02-01T00:00:00Z");
    const service = createBoardService({ repository, logger, now: () => archivedAt });

    const archived = await service.archive(context(), board().id, true);

    expect(repository.setArchived).toHaveBeenCalledWith(
      tenant,
      board().id,
      context().userId,
      archivedAt,
    );
    expect(archived.archivedAt).toEqual(archivedAt);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "board.archived", archived: true }),
      expect.any(String),
    );

    vi.mocked(repository.findById).mockResolvedValue(board({ archivedAt }));

    const repeated = await service.archive(context(), board().id, true);

    expect(repeated.isFavorite).toBe(false);
    expect(repository.setArchived).toHaveBeenCalledTimes(1);

    await service.archive(context(), board().id, false);

    expect(repository.setArchived).toHaveBeenLastCalledWith(
      tenant,
      board().id,
      context().userId,
      null,
    );
  });

  it("returns 404 when archiving a missing board", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createBoardService({ repository });

    await expect(service.archive(context(), board().id, true)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("lets viewers favorite a board and skips redundant writes", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createBoardService({ repository, logger });

    const favorited = await service.favorite(context("viewer"), board().id, { favorite: true });

    expect(repository.setFavorite).toHaveBeenCalledWith(tenant, board().id, context().userId, true);
    expect(favorited.isFavorite).toBe(true);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "board.favorited", favorite: true }),
      expect.any(String),
    );

    const unchanged = await service.favorite(context(), board().id, { favorite: false });

    expect(unchanged.isFavorite).toBe(false);
    expect(repository.setFavorite).toHaveBeenCalledTimes(1);
  });

  it("lets members delete a board and rejects viewers", async () => {
    const repository = createRepository();
    const logger = { info: vi.fn() };
    const service = createBoardService({ repository, logger });

    await expect(service.remove(context("viewer"), board().id)).rejects.toMatchObject({
      status: 403,
    });
    expect(repository.softDelete).not.toHaveBeenCalled();

    await service.remove(context(), board().id);

    expect(repository.softDelete).toHaveBeenCalledWith(tenant, board().id);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "board.deleted" }),
      expect.any(String),
    );
  });

  it("returns 404 when a delete loses the tenant race", async () => {
    const repository = createRepository({ softDelete: vi.fn(async () => false) });
    const service = createBoardService({ repository });

    await expect(service.remove(context(), board().id)).rejects.toMatchObject({ status: 404 });
  });
});
