import { AppError } from "../../lib/app-error.js";

import type { DomainEventPublisher } from "../../lib/domain-events.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { SsoEnforcedMembership, SsoServiceRepository } from "./sso.repository.js";
import type { Logger } from "pino";

export interface SsoPasswordDecision {
  action: "allow" | "break_glass";
  membership?: SsoEnforcedMembership;
}

export interface SsoEnforcementGate {
  evaluatePasswordLogin(userId: string): Promise<SsoPasswordDecision>;
  assertOAuthAllowed(userId: string): Promise<void>;
  recordBreakGlass(input: {
    userId: string;
    membership: SsoEnforcedMembership;
    ip?: string | null;
    userAgent?: string | null;
  }): Promise<void>;
}

export interface SsoEnforcementDeps {
  repository: Pick<SsoServiceRepository, "listEnforcedMemberships">;
  audit?: AuditWriter;
  events?: DomainEventPublisher;
  logger?: Pick<Logger, "info" | "warn">;
  now?: () => Date;
}

export const ssoEnforcementError = (): AppError =>
  new AppError(
    403,
    "Forbidden",
    "Your organization requires single sign-on. Sign in with your identity provider.",
    { code: "SSO_ENFORCEMENT_ACTIVE" },
  );

export function createSsoEnforcement(deps: SsoEnforcementDeps): SsoEnforcementGate {
  const now = deps.now ?? (() => new Date());

  return {
    async evaluatePasswordLogin(userId) {
      const memberships = await deps.repository.listEnforcedMemberships(userId);

      if (memberships.length === 0) {
        return { action: "allow" };
      }

      const membersOnly = memberships.find((membership) => membership.role !== "owner");

      if (membersOnly) {
        throw ssoEnforcementError();
      }

      const ownerMembership = memberships[0];

      if (!ownerMembership) {
        return { action: "allow" };
      }

      return { action: "break_glass", membership: ownerMembership };
    },

    async assertOAuthAllowed(userId) {
      const memberships = await deps.repository.listEnforcedMemberships(userId);

      if (memberships.length > 0) {
        throw ssoEnforcementError();
      }
    },

    async recordBreakGlass(input) {
      const occurredAt = now();

      deps.events?.publish({
        name: "auth.sso.break_glass",
        organizationId: input.membership.organizationId,
        actorId: input.userId,
        occurredAt,
        payload: {
          organizationSlug: input.membership.organizationSlug,
          role: input.membership.role,
        },
      });

      await deps.audit?.record({
        organizationId: input.membership.organizationId,
        actorId: input.userId,
        action: "sso.break_glass",
        entityType: "user",
        entityId: input.userId,
        metadata: { organizationSlug: input.membership.organizationSlug },
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
      });

      deps.logger?.warn(
        {
          event: "auth.sso.break_glass",
          userId: input.userId,
          organizationId: input.membership.organizationId,
        },
        "SSO break-glass login used",
      );
    },
  };
}
