import { z } from "zod";

import { AppError } from "../../lib/app-error.js";
import { createTtlCache } from "../../lib/ttl-cache.js";

import { createTenantContext, type TenantContext } from "./tenant-context.js";

import type { AccessTokenService } from "../../lib/access-token.js";
import type { TenantMembershipRecord, TenantRepository } from "./tenant.repository.js";

export type TenantRole = "owner" | "admin" | "member" | "viewer";

export interface AuthContext {
  userId: string;
  membershipId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: TenantRole;
  tenant: TenantContext;
}

export interface TenantServiceDeps {
  repository: TenantRepository;
  accessTokens: AccessTokenService;
}

export interface TenantService {
  authenticate(accessToken: string): Promise<string>;
  optionalAuthenticate(accessToken: string): Promise<string | null>;
  resolveContext(accessToken: string, organizationHeader?: string): Promise<AuthContext>;
}

const organizationHeaderSchema = z.uuid("X-Organization-Id must be a valid UUID.");

const membershipCache = createTtlCache<TenantMembershipRecord>({ maxEntries: 5_000 });
const membershipCacheSeconds = Number(process.env["READ_CACHE_SECONDS"] ?? 0);

export function clearTenantMembershipCache(): void {
  membershipCache.clear();
}

const unauthenticatedError = (): AppError =>
  new AppError(401, "Unauthorized", "Authentication is required.", {
    code: "UNAUTHENTICATED",
  });

export function createTenantService(deps: TenantServiceDeps): TenantService {
  async function authenticate(accessToken: string): Promise<string> {
    const userId = await deps.accessTokens.verify(accessToken);

    if (!userId) {
      throw unauthenticatedError();
    }

    return userId;
  }

  return {
    authenticate,

    async optionalAuthenticate(accessToken: string): Promise<string | null> {
      if (accessToken.length === 0) {
        return null;
      }

      return deps.accessTokens.verify(accessToken);
    },

    async resolveContext(accessToken, organizationHeader): Promise<AuthContext> {
      const userId = await authenticate(accessToken);
      const requestedOrganizationId =
        organizationHeader && organizationHeader.length > 0
          ? organizationHeaderSchema.parse(organizationHeader)
          : undefined;
      const cacheKey = `${userId}:${requestedOrganizationId ?? "auto"}`;
      const cachedMembership = membershipCacheSeconds > 0 ? membershipCache.get(cacheKey) : null;
      const membership =
        cachedMembership ??
        (await deps.repository.findActiveMembership(userId, requestedOrganizationId));

      if (membership && membershipCacheSeconds > 0 && !cachedMembership) {
        membershipCache.set(cacheKey, membership, membershipCacheSeconds);
      }

      if (!membership || membership.userDeletedAt !== null) {
        if (requestedOrganizationId) {
          throw new AppError(404, "Not Found", "The requested organization was not found.", {
            code: "ORGANIZATION_NOT_FOUND",
          });
        }

        throw new AppError(403, "Forbidden", "You do not have an active organization membership.", {
          code: "NO_ACTIVE_MEMBERSHIP",
        });
      }

      if (membership.emailVerifiedAt === null) {
        throw unauthenticatedError();
      }

      return {
        userId,
        membershipId: membership.membershipId,
        organizationId: membership.organizationId,
        organizationName: membership.organizationName,
        organizationSlug: membership.organizationSlug,
        role: membership.role,
        tenant: createTenantContext({ organizationId: membership.organizationId }),
      };
    },
  };
}
