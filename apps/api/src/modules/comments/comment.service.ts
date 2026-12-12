import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { CreateCommentRequest, UpdateCommentRequest } from "../../lib/contracts/comments.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorization, ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CommentCardRecord,
  CommentRecord,
  CommentServiceRepository,
  CommentWithContextRecord,
} from "./comment.repository.js";

export interface CommentServiceDeps {
  repository: CommentServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface CommentService {
  list(context: AuthContext, cardId: string): Promise<CommentRecord[]>;
  create(context: AuthContext, cardId: string, input: CreateCommentRequest): Promise<CommentRecord>;
  update(
    context: AuthContext,
    commentId: string,
    input: UpdateCommentRequest,
  ): Promise<CommentRecord>;
  remove(context: AuthContext, commentId: string): Promise<void>;
}

function isModerator(authorization: ProjectAuthorization): boolean {
  return authorization.effective.role === "owner" || authorization.effective.role === "admin";
}

function commentForbidden(): AppError {
  return new AppError(
    403,
    "Forbidden",
    "Only the author, an admin, or the owner can change this comment.",
    { code: "COMMENT_FORBIDDEN" },
  );
}

export function createCommentService(deps: CommentServiceDeps): CommentService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadCard(context: AuthContext, cardId: string): Promise<CommentCardRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function loadComment(
    context: AuthContext,
    commentId: string,
  ): Promise<CommentWithContextRecord> {
    const comment = requireTenantResource(
      await deps.repository.findById(context.tenant, commentId),
    );

    if (comment.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return comment;
  }

  async function validateMentions(context: AuthContext, mentions: string[]): Promise<void> {
    for (const userId of mentions) {
      const member = await deps.repository.findActiveMember(context.tenant, userId);

      if (member === null) {
        throw new AppError(400, "Validation Error", "A mentioned user is not an active member.", {
          code: "MENTION_NOT_MEMBER",
          errors: [
            {
              path: "mentions",
              message: "Mentions must reference active members of this organization.",
            },
          ],
        });
      }
    }
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    comment: CommentRecord,
    card: { boardId: string; projectId: string },
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? comment.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: comment.id,
        version: version.toISOString(),
        boardId: card.boardId,
        projectId: card.projectId,
        cardId: comment.cardId,
        authorId: comment.authorId,
        ...extra,
      },
      dedupeKey: `${name}:${comment.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  function publishMentions(
    context: AuthContext,
    comment: CommentRecord,
    card: { boardId: string; projectId: string },
    userIds: string[],
    occurredAt?: Date,
  ): void {
    for (const userId of userIds) {
      publishEvent("comment.mentioned", context, comment, card, { userId }, occurredAt);
    }
  }

  return {
    async list(context, cardId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:read");

      return deps.repository.list(context.tenant, cardId);
    },

    async create(context, cardId, input) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:create");
      await validateMentions(context, input.mentions);

      const comment = await deps.repository.create(
        context.tenant,
        cardId,
        context.userId,
        input.body,
        input.mentions,
      );

      publishEvent(
        "comment.created",
        context,
        comment,
        card,
        { mentions: comment.mentions },
        comment.createdAt,
      );
      publishMentions(context, comment, card, comment.mentions, comment.createdAt);

      return comment;
    },

    async update(context, commentId, input) {
      const current = await loadComment(context, commentId);
      const authorization = await deps.authorizer.authorize(
        context,
        current.projectId,
        "content:update",
      );

      if (current.authorId !== context.userId && !isModerator(authorization)) {
        throw commentForbidden();
      }

      if (input.mentions !== undefined) {
        await validateMentions(context, input.mentions);
      }

      const comment = requireTenantResource(
        await deps.repository.update(context.tenant, commentId, {
          ...(input.body !== undefined ? { body: input.body } : {}),
          ...(input.mentions !== undefined ? { mentions: input.mentions } : {}),
        }),
      );
      const addedMentions =
        input.mentions?.filter((userId) => !current.mentions.includes(userId)) ?? [];

      publishEvent("comment.updated", context, comment, current, {
        fields: Object.keys(input).filter(
          (key) => input[key as keyof UpdateCommentRequest] !== undefined,
        ),
        mentions: comment.mentions,
      });
      publishMentions(context, comment, current, addedMentions);

      return comment;
    },

    async remove(context, commentId) {
      const current = await loadComment(context, commentId);
      const authorization = await deps.authorizer.authorize(
        context,
        current.projectId,
        "content:update",
      );

      if (current.authorId !== context.userId && !isModerator(authorization)) {
        throw commentForbidden();
      }

      const deletedAt = now();
      const deleted = await deps.repository.softDelete(context.tenant, commentId, deletedAt);

      if (!deleted) {
        requireTenantResource(null);
      }

      publishEvent("comment.deleted", context, current, current, {}, deletedAt);
    },
  };
}
