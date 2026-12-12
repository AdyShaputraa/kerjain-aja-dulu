import { z } from "../zod.js";

export const COMMENT_BODY_MAX = 10000;
export const COMMENT_MENTIONS_MAX = 50;

export const commentBodySchema = z
  .string()
  .trim()
  .min(1, "Comment body is required.")
  .max(COMMENT_BODY_MAX, `Comment body must be at most ${COMMENT_BODY_MAX} characters.`);

export const commentMentionsSchema = z
  .array(z.uuid("mentions must contain valid user ids."))
  .max(COMMENT_MENTIONS_MAX, `A comment can mention at most ${COMMENT_MENTIONS_MAX} members.`)
  .refine((mentions) => new Set(mentions).size === mentions.length, {
    message: "mentions must not contain duplicates.",
  });

export const commentAuthorSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  email: z.string(),
});

export const commentSchema = z.object({
  id: z.uuid(),
  cardId: z.uuid(),
  author: commentAuthorSchema,
  body: z.string(),
  mentions: z.array(z.uuid()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const commentResponseSchema = z.object({
  comment: commentSchema,
});

export const commentCollectionResponseSchema = z.object({
  comments: z.array(commentSchema),
});

export const commentParamsSchema = z.object({
  commentId: z.uuid("Comment id must be a valid UUID."),
});

export const createCommentRequestSchema = z.object({
  body: commentBodySchema,
  mentions: commentMentionsSchema.default([]),
});

export const updateCommentRequestSchema = z
  .object({
    body: commentBodySchema.optional(),
    mentions: commentMentionsSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide a comment body or mentions to update.",
  });

export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>;
export type UpdateCommentRequest = z.infer<typeof updateCommentRequestSchema>;
export type CommentRecord = z.infer<typeof commentSchema>;
