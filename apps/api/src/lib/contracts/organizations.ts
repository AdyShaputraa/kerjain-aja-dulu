import { z } from "../zod.js";

export const ORGANIZATION_ROLE_VALUES = ["owner", "admin", "member", "viewer"] as const;
export const DEFAULT_ROLE_VALUES = ["admin", "member", "viewer"] as const;

const emailDomainSchema = z
  .string()
  .trim()
  .max(253)
  .regex(
    /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i,
    "Enter a valid email domain.",
  );

export const organizationSlugSchema = z
  .string()
  .trim()
  .min(3, "Slug must be at least 3 characters.")
  .max(50, "Slug must be at most 50 characters.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and single hyphens.");

export const organizationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  allowedEmailDomains: z.array(z.string()),
  defaultRole: z.enum(ORGANIZATION_ROLE_VALUES),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const organizationResponseSchema = z.object({
  organization: organizationSchema,
});

export const updateOrganizationRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required.")
      .max(100, "Name must be at most 100 characters.")
      .optional(),
    slug: organizationSlugSchema.optional(),
    allowedEmailDomains: z.array(emailDomainSchema).max(50).optional(),
    defaultRole: z.enum(DEFAULT_ROLE_VALUES).optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one setting to update.",
  });

export const memberSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  email: z.email(),
  name: z.string().nullable(),
  role: z.enum(ORGANIZATION_ROLE_VALUES),
  status: z.enum(["active", "invited", "suspended"]),
  createdAt: z.string(),
});

export const memberListResponseSchema = z.object({
  members: z.array(memberSchema),
});

export const updateMemberRoleRequestSchema = z.object({
  role: z.enum(ORGANIZATION_ROLE_VALUES),
});

export const updateMemberRoleResponseSchema = z.object({
  member: memberSchema,
});

export type OrganizationRoleValue = (typeof ORGANIZATION_ROLE_VALUES)[number];
export type UpdateOrganizationRequest = z.infer<typeof updateOrganizationRequestSchema>;
export type UpdateMemberRoleRequest = z.infer<typeof updateMemberRoleRequestSchema>;
