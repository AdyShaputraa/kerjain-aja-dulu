import { AppError } from "../../lib/app-error.js";
import {
  organizationSlugSchema,
  type UpdateOrganizationRequest,
} from "../../lib/contracts/organizations.js";
import { createRbacPolicy, type RbacPolicy } from "../rbac/rbac.policy.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { UpdateOrganizationRecordInput } from "./organization.repository.js";
import type { Organization } from "@prisma/client";
import type { Logger } from "pino";

export function normalizeSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeEmailDomains(domains: string[]): string[] {
  return [...new Set(domains.map((domain) => domain.trim().toLowerCase()).filter(Boolean))];
}

export interface OrganizationServiceRepository {
  findById(id: string): Promise<Organization | null>;
  update(id: string, input: UpdateOrganizationRecordInput): Promise<Organization>;
}

export interface OrganizationServiceDeps {
  repository: OrganizationServiceRepository;
  policy?: RbacPolicy;
  logger?: Pick<Logger, "info">;
}

export interface OrganizationService {
  getCurrent(context: AuthContext): Promise<Organization>;
  updateCurrent(context: AuthContext, input: UpdateOrganizationRequest): Promise<Organization>;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

export function createOrganizationService(deps: OrganizationServiceDeps): OrganizationService {
  const policy = deps.policy ?? createRbacPolicy();
  const logger = deps.logger;

  async function loadCurrent(context: AuthContext): Promise<Organization> {
    return requireTenantResource(await deps.repository.findById(context.organizationId));
  }

  return {
    async getCurrent(context) {
      policy.authorize(context.role, "organization:read");

      return loadCurrent(context);
    },

    async updateCurrent(context, input) {
      policy.authorize(context.role, "organization:update");

      const current = await loadCurrent(context);
      const update: UpdateOrganizationRecordInput = {};

      if (input.name !== undefined) {
        update.name = input.name.trim();
      }

      if (input.slug !== undefined) {
        update.slug = organizationSlugSchema.parse(input.slug);
      }

      if (input.allowedEmailDomains !== undefined) {
        update.allowedEmailDomains = normalizeEmailDomains(input.allowedEmailDomains);
      }

      if (input.defaultRole !== undefined) {
        update.defaultRole = input.defaultRole;
      }

      let organization: Organization;

      try {
        organization = await deps.repository.update(current.id, update);
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(409, "Conflict", "This organization slug is already in use.", {
            code: "SLUG_TAKEN",
            errors: [{ path: "slug", message: "This organization slug is already in use." }],
          });
        }

        throw error;
      }

      logger?.info(
        {
          event: "organization.updated",
          organizationId: organization.id,
          actorId: context.userId,
          fields: Object.keys(update),
        },
        "Organization event",
      );

      return organization;
    },
  };
}
