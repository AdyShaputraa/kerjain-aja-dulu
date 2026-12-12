import { z } from "./zod.js";

export const systemStatusSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("api"),
  timestamp: z.string(),
});

export const livenessSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("api"),
  timestamp: z.string(),
});

export const dependencyStatusSchema = z.object({
  status: z.enum(["up", "down"]),
});

export const readinessSchema = z.object({
  status: z.enum(["ok", "unavailable"]),
  dependencies: z.object({
    database: dependencyStatusSchema,
    redis: dependencyStatusSchema,
  }),
});

export const fieldErrorSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  instance: z.string(),
  requestId: z.string(),
  code: z.string().optional(),
  errors: z.array(fieldErrorSchema).optional(),
});
