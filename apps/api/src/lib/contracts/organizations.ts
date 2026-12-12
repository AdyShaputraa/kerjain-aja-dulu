import { z } from "../zod.js";

export const ORGANIZATION_ROLE_VALUES = ["owner", "admin", "member", "viewer"] as const;
export const INVITABLE_ROLE_VALUES = ["owner", "admin", "member", "viewer"] as const;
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

export const invitationSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  role: z.enum(ORGANIZATION_ROLE_VALUES),
  expiresAt: z.string(),
  createdAt: z.string(),
});

export const invitationListResponseSchema = z.object({
  invitations: z.array(invitationSchema),
});

export const createInvitationRequestSchema = z.object({
  email: z.email("Enter a valid email address.").max(320),
  role: z.enum(INVITABLE_ROLE_VALUES).default("member"),
});

export const createInvitationResponseSchema = z.object({
  invitation: invitationSchema,
});

export const invitationDetailsSchema = z.object({
  email: z.email(),
  role: z.enum(ORGANIZATION_ROLE_VALUES),
  organizationName: z.string(),
  organizationSlug: z.string(),
  expiresAt: z.string(),
  status: z.literal("pending"),
  hasAccount: z.boolean(),
});

export const acceptInvitationRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  password: z.string().min(12).max(128).optional(),
});

export const acceptInvitationResponseSchema = z.object({
  status: z.literal("accepted"),
  organizationId: z.uuid(),
  membershipId: z.uuid(),
  role: z.enum(ORGANIZATION_ROLE_VALUES),
  email: z.email(),
});

export const projectRoleAssignmentSchema = z.object({
  projectId: z.uuid(),
  userId: z.uuid(),
  role: z.enum(ORGANIZATION_ROLE_VALUES),
  effectiveRole: z.enum(ORGANIZATION_ROLE_VALUES),
});

export type OrganizationRoleValue = (typeof ORGANIZATION_ROLE_VALUES)[number];
export type UpdateOrganizationRequest = z.infer<typeof updateOrganizationRequestSchema>;
export type UpdateMemberRoleRequest = z.infer<typeof updateMemberRoleRequestSchema>;
export type CreateInvitationRequest = z.infer<typeof createInvitationRequestSchema>;
export type AcceptInvitationRequest = z.infer<typeof acceptInvitationRequestSchema>;
