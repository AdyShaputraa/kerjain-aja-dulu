import { z } from "zod";

import { AppError } from "../../lib/app-error.js";

export const tenantContextSchema = z.object({
  organizationId: z.uuid("organizationId must be a valid UUID"),
});

export interface TenantContext {
  readonly organizationId: string;
}

/**
 * Builds a validated, immutable tenant context. Invalid input raises a
 * ZodError, which the API maps to a 400 problem+json response.
 */
export function createTenantContext(input: unknown): TenantContext {
  const { organizationId } = tenantContextSchema.parse(input);

  return Object.freeze({ organizationId });
}

/**
 * The single source of the tenant filter. Repositories spread this into every
 * `where` clause instead of accepting a raw organization id.
 */
export function tenantWhere(tenant: TenantContext): { organizationId: string } {
  return { organizationId: tenant.organizationId };
}

/**
 * Rejects missing or foreign records with 404 so callers cannot distinguish
 * "does not exist" from "belongs to another organization".
 */
export function requireTenantResource<T>(resource: T | null | undefined): T {
  if (resource === null || resource === undefined) {
    throw new AppError(404, "Not Found", "The requested resource was not found.");
  }

  return resource;
}
