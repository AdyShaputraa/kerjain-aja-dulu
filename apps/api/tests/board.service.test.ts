import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createBoardService } from "../src/modules/boards/board.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  BoardRecord,
  BoardServiceRepository,
  BoardWithFavoriteRecord,
} from "../src/modules/boards/board.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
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
    snapshotContent: vi.fn(async () => ({ lists: [], cards: [], version: board().updatedAt })),
    findActiveMemberIds: vi.fn(async (_tenant, userIds) => userIds),
    findBoardLabelIds: vi.fn(async (_tenant, _boardId, labelIds) => labelIds),
    findProjectCustomFields: vi.fn(async () => []),
    findOrganizationTimezone: vi.fn(async () => "UTC"),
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

function createEvents(): DomainEventPublisher {
  return { publish: vi.fn() };
}

function setup(
  repository: BoardServiceRepository,
  overrides: {
    authorizer?: ProjectAuthorizer;
    events?: DomainEventPublisher;
    now?: () => Date;
  } = {},
) {
  const authorizer = overrides.authorizer ?? createAuthorizer();
  const events = overrides.events ?? createEvents();
  const service = createBoardService({
    repository,
    authorizer,
    events,
    ...(overrides.now ? { now: overrides.now } : {}),
  });

  return { service, authorizer, events };
}

describe("board service", () => {
  it("lists boards for viewers after authorizing the project", async () => {
    const repository = createRepository();
    const { service, authorizer } = setup(repository);

    const result = await service.list(context("viewer"), projectId, { archived: false });

    expect(result).toHaveLength(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
    expect(repository.list).toHaveBeenCalledWith(tenant, projectId, context().userId, {
      archived: false,
    });
  });

  it("returns 404 for a project outside the tenant", async () => {
    const repository = createRepository();
    const authorizer = createAuthorizer();
    vi.mocked(authorizer.authorize).mockRejectedValue(
      new AppError(404, "Not Found", "Missing project."),
    );
    const { service } = setup(repository, { authorizer });

    await expect(service.list(context(), projectId, { archived: false })).rejects.toMatchObject({
      status: 404,
    });
    expect(repository.list).not.toHaveBeenCalled();
  });

  it("returns 404 for a missing board", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const { service } = setup(repository);

    await expect(service.get(context(), board().id)).rejects.toMatchObject({ status: 404 });
  });

  it("creates a board with a preset and publishes the event", async () => {
    const repository = createRepository();
    const events = createEvents();
    const { service } = setup(repository, { events });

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
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "board.created",
        organizationId: tenant.organizationId,
        payload: expect.objectContaining({
          projectId,
          entityId: board().id,
          backgroundPreset: "sunset",
        }),
      }),
    );
  });

  it("stores an empty description as null", async () => {
    const repository = createRepository();
    const { service } = setup(repository);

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
    const { service } = setup(repository);

    await expect(
      service.create(context("viewer"), projectId, {
        name: "Roadmap",
        backgroundPreset: "ocean",
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("updates fields and publishes the event", async () => {
    const repository = createRepository();
    const events = createEvents();
    const { service } = setup(repository, { events });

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
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "board.updated",
        payload: expect.objectContaining({
          fields: ["name", "description", "backgroundPreset"],
        }),
      }),
    );
  });

  it("denies updates to viewers and returns 404 on races", async () => {
    const repository = createRepository({ update: vi.fn(async () => null) });
    const { service } = setup(repository);

    await expect(
      service.update(context("viewer"), board().id, { name: "Nope" }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(service.update(context(), board().id, { name: "Renamed" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("archives, restores, and skips redundant archive updates", async () => {
    const repository = createRepository();
    const archivedAt = new Date("2026-02-01T00:00:00Z");
    const events = createEvents();
    const { service } = setup(repository, { events, now: () => archivedAt });

    const archived = await service.archive(context(), board().id, true);

    expect(repository.setArchived).toHaveBeenCalledWith(
      tenant,
      board().id,
      context().userId,
      archivedAt,
    );
    expect(archived.archivedAt).toEqual(archivedAt);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "board.archived",
        payload: expect.objectContaining({ archived: true }),
      }),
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
    const { service } = setup(repository);

    await expect(service.archive(context(), board().id, true)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("lets viewers favorite a board and skips redundant writes", async () => {
    const repository = createRepository();
    const events = createEvents();
    const { service } = setup(repository, { events });

    const favorited = await service.favorite(context("viewer"), board().id, { favorite: true });

    expect(repository.setFavorite).toHaveBeenCalledWith(tenant, board().id, context().userId, true);
    expect(favorited.isFavorite).toBe(true);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "board.favorited",
        payload: expect.objectContaining({ favorite: true }),
      }),
    );

    const unchanged = await service.favorite(context(), board().id, { favorite: false });

    expect(unchanged.isFavorite).toBe(false);
    expect(repository.setFavorite).toHaveBeenCalledTimes(1);
  });

  it("lets members delete a board and rejects viewers", async () => {
    const repository = createRepository();
    const events = createEvents();
    const { service } = setup(repository, { events });

    await expect(service.remove(context("viewer"), board().id)).rejects.toMatchObject({
      status: 403,
    });
    expect(repository.softDelete).not.toHaveBeenCalled();

    await service.remove(context(), board().id);

    expect(repository.softDelete).toHaveBeenCalledWith(tenant, board().id);
    expect(events.publish).toHaveBeenCalledWith(expect.objectContaining({ name: "board.deleted" }));
  });

  it("returns 404 when a delete loses the tenant race", async () => {
    const repository = createRepository({ softDelete: vi.fn(async () => false) });
    const { service } = setup(repository);

    await expect(service.remove(context(), board().id)).rejects.toMatchObject({ status: 404 });
  });

  it("builds a board snapshot with a version from the newest item", async () => {
    const newest = new Date("2026-03-01T12:00:00Z");
    const repository = createRepository({
      snapshotContent: vi.fn(async () => ({
        lists: [
          {
            id: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
            boardId: board().id,
            name: "Todo",
            position: "i",
            createdAt: new Date("2026-01-01T00:00:00Z"),
            updatedAt: new Date("2026-01-02T00:00:00Z"),
          },
        ],
        cards: [
          {
            id: "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
            boardId: board().id,
            listId: "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
            sprintId: null,
            type: "task" as const,
            title: "Ship it",
            position: "i",
            backlogRank: "000000000001",
            dueDate: null,
            createdAt: new Date("2026-01-01T00:00:00Z"),
            updatedAt: newest,
          },
        ],
        version: newest,
      })),
    });
    const { service, authorizer } = setup(repository);

    const snapshot = await service.snapshot(context("viewer"), board().id);

    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
    expect(repository.snapshotContent).toHaveBeenCalledWith(tenant, board().id, {
      assigneeIds: [],
      labelIds: [],
      customFields: [],
    });
    expect(snapshot.version).toBe(newest.toISOString());
    expect(snapshot.etag).toBe(`"${board().id}-${newest.getTime()}-1-1-|||"`);
    expect(snapshot.lists).toHaveLength(1);
    expect(snapshot.cards).toHaveLength(1);
  });

  it("combines assignee, label, and due filters before loading the snapshot", async () => {
    const assigneeId = "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
    const labelId = "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
    const repository = createRepository({
      findOrganizationTimezone: vi.fn(async () => "Asia/Jakarta"),
    });
    const { service } = setup(repository, {
      now: () => new Date("2026-12-13T08:00:00.000Z"),
    });

    await service.snapshot(context(), board().id, {
      assignee: [assigneeId],
      label: [labelId],
      due: "today",
    });

    expect(repository.snapshotContent).toHaveBeenCalledWith(tenant, board().id, {
      assigneeIds: [assigneeId],
      labelIds: [labelId],
      customFields: [],
      due: {
        from: new Date("2026-12-12T17:00:00.000Z"),
        to: new Date("2026-12-13T17:00:00.000Z"),
      },
    });
  });

  it("passes a none due filter and the overdue window", async () => {
    const repository = createRepository();
    const { service } = setup(repository, {
      now: () => new Date("2026-12-13T08:00:00.000Z"),
    });

    await service.snapshot(context(), board().id, { due: "none" });
    expect(repository.snapshotContent).toHaveBeenLastCalledWith(tenant, board().id, {
      assigneeIds: [],
      labelIds: [],
      customFields: [],
      due: { none: true },
    });

    await service.snapshot(context(), board().id, { due: "overdue" });
    expect(repository.snapshotContent).toHaveBeenLastCalledWith(tenant, board().id, {
      assigneeIds: [],
      labelIds: [],
      customFields: [],
      due: { from: new Date(0), to: new Date("2026-12-13T00:00:00.000Z") },
    });
  });

  it("rejects unknown assignee and label filters", async () => {
    const repository = createRepository({
      findActiveMemberIds: vi.fn(async () => []),
    });
    const { service } = setup(repository);

    await expect(
      service.snapshot(context(), board().id, {
        assignee: ["cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e"],
      }),
    ).rejects.toMatchObject({ status: 400, code: "FILTER_ASSIGNEE_NOT_FOUND" });

    const labelRepository = createRepository({
      findBoardLabelIds: vi.fn(async () => []),
    });
    const labelSetup = setup(labelRepository);

    await expect(
      labelSetup.service.snapshot(context(), board().id, {
        label: ["df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e"],
      }),
    ).rejects.toMatchObject({ status: 400, code: "FILTER_LABEL_NOT_FOUND" });
  });

  it("uses the board timestamp for an empty snapshot and returns 404 when missing", async () => {
    const repository = createRepository({
      snapshotContent: vi.fn(async () => ({
        lists: [],
        cards: [],
        version: new Date(0),
      })),
    });
    const { service } = setup(repository);

    const snapshot = await service.snapshot(context(), board().id);

    expect(snapshot.version).toBe(board().updatedAt.toISOString());

    vi.mocked(repository.findById).mockResolvedValue(null);

    await expect(service.snapshot(context(), board().id)).rejects.toMatchObject({ status: 404 });
  });
});
