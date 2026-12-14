import { z } from "../zod.js";

export const SSO_PROVIDER_VALUES = ["oidc", "saml"] as const;
export const SSO_ROLE_VALUES = ["owner", "admin", "member", "viewer"] as const;
export const SSO_MAPPED_ROLE_VALUES = ["admin", "member", "viewer"] as const;
export const SSO_TEST_STATUS_VALUES = ["success", "failed"] as const;

export const SSO_ENFORCEMENT_CONFIRMATION_REQUIRED = "SSO_ENFORCEMENT_CONFIRMATION_REQUIRED";

const remoteUrlSchema = z
  .url("Enter a valid URL.")
  .max(2048)
  .refine((value) => value.startsWith("https://") || value.startsWith("http://"), {
    message: "Use an http or https URL.",
  });

export const ssoAttributeMappingSchema = z
  .object({
    email: z.string().trim().min(1, "Email attribute is required.").max(200).default("email"),
    name: z.string().trim().min(1).max(200).default("name"),
  })
  .strict();

export const ssoRoleRuleSchema = z
  .object({
    value: z.string().trim().min(1, "Role mapping value is required.").max(200),
    role: z.enum(SSO_ROLE_VALUES),
  })
  .strict();

export const ssoRoleMappingSchema = z
  .object({
    claim: z.string().trim().min(1, "Role claim is required.").max(200).default("groups"),
    rules: z.array(ssoRoleRuleSchema).max(100).default([]),
    defaultRole: z.enum(SSO_MAPPED_ROLE_VALUES).optional(),
  })
  .strict();

export const ssoConfigSchema = z.object({
  provider: z.enum(SSO_PROVIDER_VALUES),
  enabled: z.boolean(),
  enforced: z.boolean(),
  issuer: z.string().nullable(),
  clientId: z.string().nullable(),
  hasClientSecret: z.boolean(),
  metadataUrl: z.string().nullable(),
  ssoUrl: z.string().nullable(),
  certificate: z.string().nullable(),
  attributeMapping: ssoAttributeMappingSchema,
  roleMapping: ssoRoleMappingSchema,
  testedAt: z.string().nullable(),
  testStatus: z.enum(SSO_TEST_STATUS_VALUES).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ssoConfigResponseSchema = z.object({ sso: ssoConfigSchema });

export const updateSsoConfigRequestSchema = z
  .object({
    provider: z.enum(SSO_PROVIDER_VALUES).optional(),
    enabled: z.boolean().optional(),
    enforced: z.boolean().optional(),
    confirmEnforcement: z.boolean().optional(),
    issuer: z.string().trim().min(1).max(2048).optional(),
    clientId: z.string().trim().min(1).max(500).optional(),
    clientSecret: z.string().min(1, "Client secret is required.").max(2000).optional(),
    metadataUrl: remoteUrlSchema.optional(),
    ssoUrl: remoteUrlSchema.optional(),
    certificate: z.string().trim().min(1).max(20000).optional(),
    attributeMapping: ssoAttributeMappingSchema.optional(),
    roleMapping: ssoRoleMappingSchema.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const hasSetting = Object.entries(value).some(
      ([key, entry]) => key !== "confirmEnforcement" && entry !== undefined,
    );

    if (!hasSetting) {
      context.addIssue({
        code: "custom",
        path: ["provider"],
        message: "Provide at least one SSO setting to update.",
      });
    }

    if (!value.roleMapping) {
      return;
    }

    const seen = new Set<string>();

    for (const [index, rule] of value.roleMapping.rules.entries()) {
      if (seen.has(rule.value)) {
        context.addIssue({
          code: "custom",
          path: ["roleMapping", "rules", index, "value"],
          message: "Each role mapping value must be unique.",
        });
      }

      seen.add(rule.value);
    }
  });

export const ssoTestCheckSchema = z.object({
  name: z.string(),
  ok: z.boolean(),
});

export type SsoTestCheck = z.infer<typeof ssoTestCheckSchema>;

export const ssoTestResponseSchema = z.object({
  status: z.enum(SSO_TEST_STATUS_VALUES),
  message: z.string(),
  checks: z.array(ssoTestCheckSchema),
  testedAt: z.string(),
});

export const ssoPublicStatusSchema = z.object({
  organizationName: z.string(),
  provider: z.enum(SSO_PROVIDER_VALUES),
  enforced: z.boolean(),
});

export const ssoPublicStatusResponseSchema = z.object({ sso: ssoPublicStatusSchema });

export type SsoProviderValue = (typeof SSO_PROVIDER_VALUES)[number];
export type SsoRoleValue = (typeof SSO_ROLE_VALUES)[number];
export type SsoMappedRoleValue = (typeof SSO_MAPPED_ROLE_VALUES)[number];
export type SsoAttributeMapping = z.infer<typeof ssoAttributeMappingSchema>;
export type SsoRoleMapping = z.infer<typeof ssoRoleMappingSchema>;
export type UpdateSsoConfigRequest = z.infer<typeof updateSsoConfigRequestSchema>;
export type SsoConfigView = z.infer<typeof ssoConfigSchema>;
export type SsoPublicStatus = z.infer<typeof ssoPublicStatusSchema>;
export type SsoTestResponse = z.infer<typeof ssoTestResponseSchema>;
