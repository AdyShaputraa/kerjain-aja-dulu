import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";
import { createMemoryPresenceStore } from "../src/modules/realtime/realtime.presence";
import { createRealtimeService } from "../src/modules/realtime/realtime.service";

import type { PresenceMember } from "../src/lib/contracts/realtime";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { PresenceStore } from "../src/modules/realtime/realtime.presence";
import type {
  RealtimeBoardRecord,
  RealtimeMemberRecord,
  RealtimeServiceRepository,
} from "../src/modules/realtime/realtime.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const userId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member"): AuthContext {
  return {
    userId,
    membershipId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function board(overrides: Partial<RealtimeBoardRecord> = {}): RealtimeBoardRecord {
  return { id: boardId, projectId, ...overrides };
}

function member(overrides: Partial<RealtimeMemberRecord> = {}): RealtimeMemberRecord {
  return { userId, name: "Andi", email: "andi@example.com", ...overrides };
}

function createRepository(
  overrides: Partial<RealtimeServiceRepository> = {},
): RealtimeServiceRepository {
  return {
    findBoard: vi.fn(async () => board()),
    findProject: vi.fn(async () => ({ id: projectId })),
    findActiveMember: vi.fn(async () => member()),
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

function presenceMember(overrides: Partial<PresenceMember> = {}): PresenceMember {
  return {
    userId,
    name: "Andi",
    email: "andi@example.com",
    joinedAt: "2026-01-01T00:00:00.000Z",
    lastSeenAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function createService(
  repository: RealtimeServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  presence: PresenceStore = createMemoryPresenceStore(),
) {
  return createRealtimeService({
    repository,
    authorizer,
    presence,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  });
}

describe("realtime service", () => {
  it("authorizes board reads before exposing presence", async () => {
    const authorizer = createAuthorizer();
    const service = createService(createRepository(), authorizer);

    await expect(service.listPresence(context("viewer"), boardId)).resolves.toEqual([]);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("returns 404 for a board from another organization", async () => {
    const service = createService(createRepository({ findBoard: vi.fn(async () => null) }));

    await expect(service.listPresence(context(), boardId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("rejects a board when the project role cannot read", async () => {
    const authorizer = createAuthorizer();

    authorizer.authorize = vi.fn(async () => {
      throw new AppError(403, "Forbidden", "No permission.", { code: "FORBIDDEN" });
    });

    const service = createService(createRepository(), authorizer);

    await expect(service.join(context(), boardId)).rejects.toMatchObject({ status: 403 });
  });

  it("adds the authenticated member to presence on join", async () => {
    const presence = createMemoryPresenceStore({
      now: () => new Date("2026-01-01T00:00:00.000Z"),
    });
    const service = createService(createRepository(), createAuthorizer(), presence);

    const snapshot = await service.join(context(), boardId);

    expect(snapshot.boardId).toBe(boardId);
    expect(snapshot.users).toEqual([presenceMember()]);
    await expect(presence.list(boardId)).resolves.toEqual([presenceMember()]);
  });

  it("rejects join when the user is no longer an active member", async () => {
    const service = createService(createRepository({ findActiveMember: vi.fn(async () => null) }));

    await expect(service.join(context(), boardId)).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });

  it("removes presence on leave and updates the heartbeat", async () => {
    let now = new Date("2026-01-01T00:00:00.000Z");
    const presence = createMemoryPresenceStore({ now: () => now });
    const service = createRealtimeService({
      repository: createRepository(),
      authorizer: createAuthorizer(),
      presence,
      now: () => now,
    });

    await service.join(context(), boardId);
    now = new Date("2026-01-01T00:00:20.000Z");
    await service.heartbeat(context(), boardId);

    const [current] = await presence.list(boardId);

    expect(current?.lastSeenAt).toBe("2026-01-01T00:00:20.000Z");

    const snapshot = await service.leave(context(), boardId);

    expect(snapshot.users).toEqual([]);
  });

  it("removes presence with only the user and tenant on disconnect", async () => {
    const presence = createMemoryPresenceStore();
    const service = createService(createRepository(), createAuthorizer(), presence);

    await service.join(context(), boardId);

    const snapshot = await service.removePresence({ userId, tenant }, boardId);

    expect(snapshot.users).toEqual([]);
  });
});
