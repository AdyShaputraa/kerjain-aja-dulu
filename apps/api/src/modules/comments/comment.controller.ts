import { cardParamsSchema } from "../../lib/contracts/cards.js";
import {
  commentParamsSchema,
  createCommentRequestSchema,
  updateCommentRequestSchema,
} from "../../lib/contracts/comments.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { CommentRecord } from "./comment.repository.js";
import type { CommentService } from "./comment.service.js";
import type { Request, Response } from "express";

function publicComment(comment: CommentRecord) {
  return {
    id: comment.id,
    cardId: comment.cardId,
    author: {
      id: comment.author.id,
      name: comment.author.name,
      email: comment.author.email,
    },
    body: comment.body,
    mentions: comment.mentions,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
  };
}

export interface CommentController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createCommentController(service: CommentService): CommentController {
  return {
    async list(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const comments = await service.list(context, cardId);

      response.status(200).json({ comments: comments.map(publicComment) });
    },

    async create(context, request, response) {
      const { cardId } = cardParamsSchema.parse(request.params);
      const input = createCommentRequestSchema.parse(request.body);
      const comment = await service.create(context, cardId, input);

      response.status(201).json({ comment: publicComment(comment) });
    },

    async update(context, request, response) {
      const { commentId } = commentParamsSchema.parse(request.params);
      const input = updateCommentRequestSchema.parse(request.body);
      const comment = await service.update(context, commentId, input);

      response.status(200).json({ comment: publicComment(comment) });
    },

    async remove(context, request, response) {
      const { commentId } = commentParamsSchema.parse(request.params);

      await service.remove(context, commentId);

      response.status(204).send();
    },
  };
}
