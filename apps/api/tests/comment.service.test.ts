import { describe, expect, it, vi } from "vitest";

import { AppError } from "../src/lib/app-error";
import { createCommentService } from "../src/modules/comments/comment.service";
import { can, type RbacAction } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type {
  CommentCardRecord,
  CommentRecord,
  CommentServiceRepository,
  CommentWithContextRecord,
} from "../src/modules/comments/comment.repository";
import type { ProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const boardId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const cardId = "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const commentId = "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const actorId = "af0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const authorId = "bf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const mentionId = "cf0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function context(role: AuthContext["role"] = "member", userId = actorId): AuthContext {
  return {
    userId,
    membershipId: "df0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function card(overrides: Partial<CommentCardRecord> = {}): CommentCardRecord {
  return { id: cardId, boardId, projectId, listArchivedAt: null, ...overrides };
}

function comment(overrides: Partial<CommentRecord> = {}): CommentRecord {
  return {
    id: commentId,
    cardId,
    authorId: actorId,
    body: "Hello",
    mentions: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    author: { id: authorId, name: "Author", email: "author@example.com" },
    ...overrides,
  };
}

function commentWithContext(
  overrides: Partial<CommentWithContextRecord> = {},
): CommentWithContextRecord {
  return { ...comment(), boardId, projectId, listArchivedAt: null, ...overrides };
}

function createRepository(
  overrides: Partial<CommentServiceRepository> = {},
): CommentServiceRepository {
  return {
    findCard: vi.fn(async () => card()),
    list: vi.fn(async () => [comment()]),
    findById: vi.fn(async () => commentWithContext()),
    findActiveMember: vi.fn(async () => ({ userId: mentionId })),
    create: vi.fn(async () => comment()),
    update: vi.fn(async () => comment({ body: "Updated" })),
    softDelete: vi.fn(async () => true),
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

function createService(
  repository: CommentServiceRepository = createRepository(),
  authorizer: ProjectAuthorizer = createAuthorizer(),
  events: DomainEventPublisher = createEvents(),
) {
  return createCommentService({ repository, authorizer, events });
}

describe("comment service", () => {
  it("lists comments after read authorization", async () => {
    const authorizer = createAuthorizer();
    const service = createService(createRepository(), authorizer);

    await expect(service.list(context("viewer"), cardId)).resolves.toHaveLength(1);
    expect(authorizer.authorize).toHaveBeenCalledWith(context("viewer"), projectId, "content:read");
  });

  it("blocks viewers from creating comments", async () => {
    const service = createService();

    await expect(
      service.create(context("viewer"), cardId, { body: "Hi", mentions: [] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("creates a comment, validates mentions, and publishes events", async () => {
    const repository = createRepository({
      create: vi.fn(async (_tenant, _cardId, _authorId, body, mentions) =>
        comment({ body, mentions }),
      ),
    });
    const events = createEvents();
    const service = createService(repository, createAuthorizer(), events);

    const created = await service.create(context(), cardId, {
      body: "Hello @Author",
      mentions: [mentionId],
    });

    expect(repository.findActiveMember).toHaveBeenCalledWith(tenant, mentionId);
    expect(repository.create).toHaveBeenCalledWith(tenant, cardId, actorId, "Hello @Author", [
      mentionId,
    ]);
    expect(created.mentions).toEqual([mentionId]);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "comment.created" }),
    );
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "comment.mentioned",
        payload: expect.objectContaining({ userId: mentionId, cardId }),
      }),
    );
  });

  it("rejects mentions that are not active members", async () => {
    const repository = createRepository({ findActiveMember: vi.fn(async () => null) });
    const service = createService(repository);

    await expect(
      service.create(context(), cardId, { body: "Hi", mentions: [mentionId] }),
    ).rejects.toMatchObject({ status: 400, code: "MENTION_NOT_MEMBER" });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("lets the author edit their comment", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => commentWithContext({ authorId: actorId })),
    });
    const service = createService(repository);

    await expect(service.update(context(), commentId, { body: "Updated" })).resolves.toMatchObject({
      body: "Updated",
    });
  });

  it("blocks a member from editing someone else's comment", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => commentWithContext({ authorId, body: "Original" })),
    });
    const service = createService(repository);

    await expect(service.update(context(), commentId, { body: "Hijack" })).rejects.toMatchObject({
      status: 403,
      code: "COMMENT_FORBIDDEN",
    });
  });

  it("lets an admin moderate another author's comment", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => commentWithContext({ authorId })),
    });
    const service = createService(repository);

    await expect(
      service.update(context("admin"), commentId, { body: "Moderated" }),
    ).resolves.toBeDefined();
  });

  it("soft deletes a comment and publishes comment.deleted", async () => {
    const events = createEvents();
    const service = createService(createRepository(), createAuthorizer(), events);

    await service.remove(context(), commentId);

    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "comment.deleted" }),
    );
  });

  it("hides comments on archived cards", async () => {
    const repository = createRepository({
      findCard: vi.fn(async () => card({ listArchivedAt: new Date() })),
    });
    const service = createService(repository);

    await expect(service.list(context(), cardId)).rejects.toMatchObject({ status: 404 });
  });

  it("returns 404 when the comment is missing", async () => {
    const repository = createRepository({ findById: vi.fn(async () => null) });
    const service = createService(repository);

    await expect(service.update(context(), commentId, { body: "Nope" })).rejects.toMatchObject({
      status: 404,
    });
  });
});
