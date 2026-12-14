import { env } from "../../env.js";
import { domainEvents } from "../../lib/domain-events.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { mailer } from "../../lib/mailer.js";
import { createSecretBox } from "../../lib/secret-box.js";
import { auditServiceRepository } from "../audit/audit.repository.js";
import { createAuditService } from "../audit/audit.service.js";
import { createAccessTokenService } from "../auth/auth.jwt.js";
import { authRepository } from "../auth/auth.repository.js";
import { createAuthService } from "../auth/auth.service.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";

import { createSsoLoginService, type SsoLoginService } from "./sso-login.service.js";
import { createSsoEnforcement, type SsoEnforcementGate } from "./sso.enforcement.js";
import { createOidcClient } from "./sso.oidc.js";
import { ssoRepository } from "./sso.repository.js";
import { createSamlMetadataResolver } from "./sso.saml.js";
import { createSsoAdminService, type SsoAdminService } from "./sso.service.js";

import type { Logger } from "pino";

function createSsoAudit(logger: Logger) {
  return createAuditService({
    repository: auditServiceRepository,
    policy: createRbacPolicy({ logger }),
    events: domainEvents,
  });
}

export function createDefaultSsoEnforcement(logger: Logger = defaultLogger): SsoEnforcementGate {
  return createSsoEnforcement({
    repository: ssoRepository,
    audit: createSsoAudit(logger),
    events: domainEvents,
    logger,
  });
}

export function createDefaultSsoSecretBox() {
  return createSecretBox(
    env.SSO_ENCRYPTION_KEY ?? env.TWO_FACTOR_ENCRYPTION_KEY ?? `${env.JWT_REFRESH_SECRET}:sso`,
  );
}

export function createDefaultSsoAdminService(): SsoAdminService {
  return createSsoAdminService({
    repository: ssoRepository,
    secretBox: createDefaultSsoSecretBox(),
    oidc: createOidcClient(),
    samlMetadata: createSamlMetadataResolver(),
    apiPublicUrl: env.API_PUBLIC_URL,
    policy: createRbacPolicy({ logger: defaultLogger }),
    events: domainEvents,
    audit: createSsoAudit(defaultLogger),
    logger: defaultLogger,
  });
}

export function createDefaultSsoLoginService(): SsoLoginService {
  const sessions = createAuthService({
    repository: authRepository,
    mailer,
    logger: defaultLogger,
    appUrl: env.APP_URL,
    accessTokens: createAccessTokenService({ secret: env.JWT_ACCESS_SECRET }),
  });

  return createSsoLoginService({
    repository: ssoRepository,
    secretBox: createDefaultSsoSecretBox(),
    oidc: createOidcClient(),
    samlMetadata: createSamlMetadataResolver(),
    sessions,
    apiPublicUrl: env.API_PUBLIC_URL,
    webUrl: env.APP_URL,
    flowSecret: `${env.JWT_ACCESS_SECRET}:sso-flow`,
    events: domainEvents,
    audit: createSsoAudit(defaultLogger),
    logger: defaultLogger,
  });
}
