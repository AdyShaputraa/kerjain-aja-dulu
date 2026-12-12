import { z } from "../zod.js";

export const PROJECT_NAME_MAX = 100;
export const PROJECT_DESCRIPTION_MAX = 1000;
export const PROJECT_KEY_MIN = 2;
export const PROJECT_KEY_MAX = 10;

export const projectKeySchema = z
  .string()
  .trim()
  .min(PROJECT_KEY_MIN, `Key must be at least ${PROJECT_KEY_MIN} characters.`)
  .max(PROJECT_KEY_MAX, `Key must be at most ${PROJECT_KEY_MAX} characters.`)
  .regex(/^[A-Za-z0-9]+$/, "Key must contain only letters and numbers.");

export const projectNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(PROJECT_NAME_MAX, `Name must be at most ${PROJECT_NAME_MAX} characters.`);

export const projectDescriptionSchema = z
  .string()
  .trim()
  .max(
    PROJECT_DESCRIPTION_MAX,
    `Description must be at most ${PROJECT_DESCRIPTION_MAX} characters.`,
  )
  .nullable();

export const projectSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  key: z.string(),
  description: z.string().nullable(),
  archivedAt: z.string().nullable(),
  isFavorite: z.boolean(),
  createdById: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const projectResponseSchema = z.object({
  project: projectSchema,
});

export const projectListResponseSchema = z.object({
  projects: z.array(projectSchema),
});

export const projectParamsSchema = z.object({
  projectId: z.uuid("Project id must be a valid UUID."),
});

export const createProjectRequestSchema = z.object({
  name: projectNameSchema,
  key: projectKeySchema,
  description: projectDescriptionSchema.optional(),
});

export const updateProjectRequestSchema = z
  .object({
    name: projectNameSchema.optional(),
    key: projectKeySchema.optional(),
    description: projectDescriptionSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one project field to update.",
  });

export const archiveProjectRequestSchema = z.object({
  archived: z.boolean().default(true),
});

export const favoriteProjectRequestSchema = z.object({
  favorite: z.boolean(),
});

export const listProjectsQuerySchema = z.object({
  archived: z.enum(["true", "false", "all"]).default("false"),
  favorite: z.enum(["true", "false"]).optional(),
});

export const projectAccessRoleSchema = z.enum(["owner", "admin", "member", "viewer"]);

export const projectAccessMemberSchema = z.object({
  userId: z.uuid(),
  email: z.email(),
  name: z.string().nullable(),
  organizationRole: projectAccessRoleSchema,
  overrideRole: projectAccessRoleSchema.nullable(),
  effectiveRole: projectAccessRoleSchema,
  source: z.enum(["organization", "project_override", "admin_bypass"]),
});

export const projectAccessListResponseSchema = z.object({
  members: z.array(projectAccessMemberSchema),
});

export const projectAccessResponseSchema = z.object({
  member: projectAccessMemberSchema,
});

export const setProjectAccessRequestSchema = z.object({
  role: projectAccessRoleSchema,
});

export const projectAccessParamsSchema = z.object({
  projectId: z.uuid("Project id must be a valid UUID."),
  userId: z.uuid("User id must be a valid UUID."),
});

export type ProjectAccessRole = z.infer<typeof projectAccessRoleSchema>;
export type ProjectAccessMember = z.infer<typeof projectAccessMemberSchema>;
export type SetProjectAccessRequest = z.infer<typeof setProjectAccessRequestSchema>;

export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>;
export type UpdateProjectRequest = z.infer<typeof updateProjectRequestSchema>;
export type ArchiveProjectRequest = z.infer<typeof archiveProjectRequestSchema>;
export type FavoriteProjectRequest = z.infer<typeof favoriteProjectRequestSchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
