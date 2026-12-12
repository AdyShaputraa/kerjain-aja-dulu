import { createAccessTokenService } from "../../lib/access-token.js";

import { tenantRepository } from "./tenant.repository.js";
import { createTenantService, type TenantService } from "./tenant.service.js";

export async function createDefaultTenantService(): Promise<TenantService> {
  const { env } = await import("../../env.js");

  return createTenantService({
    repository: tenantRepository,
    accessTokens: createAccessTokenService({ secret: env.JWT_ACCESS_SECRET }),
  });
}
