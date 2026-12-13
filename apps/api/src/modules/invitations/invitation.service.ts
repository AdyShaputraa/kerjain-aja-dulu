import { AppError } from "../../lib/app-error.js";
import { hashPassword } from "../../lib/password.js";
import { createOpaqueToken, hashToken } from "../../lib/tokens.js";
import { createRbacPolicy, type RbacPolicy } from "../rbac/rbac.policy.js";

import { buildInvitationEmail } from "./invitation.emails.js";

import type {
  CreateInvitationRequest,
  AcceptInvitationRequest,
} from "../../lib/contracts/organizations.js";
import type { Mailer } from "../../lib/mailer.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  AcceptedInvitationRecord,
  InvitationServiceRepository,
  InvitationWithOrganizationRecord,
} from "./invitation.repository.js";
import type { Logger } from "pino";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const INVITATION_ROLES = ["owner", "admin", "member", "viewer"] as const;

export type InvitationRole = (typeof INVITATION_ROLES)[number];

export interface InvitationRecord {
  id: string;
  organizationId: string;
  email: string;
  role: InvitationRole;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface InvitationDetails {
  email: string;
  role: InvitationRole;
  organizationName: string;
  organizationSlug: string;
  expiresAt: Date;
  status: "pending";
  hasAccount: boolean;
}

export interface InvitationServiceDeps {
  repository: InvitationServiceRepository;
  mailer: Mailer;
  audit?: AuditWriter;
  logger: Pick<Logger, "info">;
  appUrl: string;
  policy?: RbacPolicy;
  now?: () => Date;
  generateToken?: () => string;
}

export interface InvitationService {
  list(context: AuthContext): Promise<InvitationRecord[]>;
  create(context: AuthContext, input: CreateInvitationRequest): Promise<InvitationRecord>;
  getDetails(token: string): Promise<InvitationDetails>;
  accept(
    token: string,
    requestUserId: string | null,
    input: AcceptInvitationRequest,
  ): Promise<AcceptedInvitationRecord>;
  revoke(context: AuthContext, invitationId: string): Promise<void>;
}

export function normalizeInvitationEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assertCanInviteRole(actorRole: InvitationRole, targetRole: InvitationRole): void {
  if (actorRole === "owner") {
    return;
  }

  if (actorRole === "admin" && (targetRole === "member" || targetRole === "viewer")) {
    return;
  }

  throw new AppError(403, "Forbidden", "You cannot invite a member with that role.", {
    code: "ROLE_ASSIGNMENT_FORBIDDEN",
  });
}

export function assertInvitationUsable(record: InvitationRecord, now: Date): void {
  if (record.acceptedAt !== null) {
    throw new AppError(410, "Gone", "This invitation has already been accepted.", {
      code: "INVITATION_ALREADY_ACCEPTED",
    });
  }

  if (record.revokedAt !== null) {
    throw new AppError(410, "Gone", "This invitation has been revoked.", {
      code: "INVITATION_REVOKED",
    });
  }

  if (record.expiresAt.getTime() <= now.getTime()) {
    throw new AppError(410, "Gone", "This invitation has expired.", {
      code: "INVITATION_EXPIRED",
    });
  }
}

const notFoundError = (): AppError =>
  new AppError(404, "Not Found", "The requested invitation was not found.", {
    code: "INVITATION_NOT_FOUND",
  });

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

export function createInvitationService(deps: InvitationServiceDeps): InvitationService {
  const policy = deps.policy ?? createRbacPolicy();
  const now = deps.now ?? (() => new Date());
  const generateToken = deps.generateToken ?? createOpaqueToken;
  const baseUrl = deps.appUrl.replace(/\/+$/, "");

  function assertOrganizationVisible(record: InvitationWithOrganizationRecord): void {
    if (record.organization.deletedAt !== null) {
      throw notFoundError();
    }
  }

  return {
    async list(context) {
      policy.requireOrgRole(context.role, ["owner", "admin"]);

      return deps.repository.listPending(context.tenant, now());
    },

    async create(context, input) {
      policy.authorize(context.role, "membership:invite");

      const email = normalizeInvitationEmail(input.email);
      const role = input.role;

      assertCanInviteRole(context.role, role);

      if (await deps.repository.findActiveMembershipByEmail(context.tenant, email)) {
        throw new AppError(409, "Conflict", "This person is already an organization member.", {
          code: "ALREADY_MEMBER",
          errors: [{ path: "email", message: "This person is already an organization member." }],
        });
      }

      if (await deps.repository.findPendingByEmail(context.tenant, email, now())) {
        throw new AppError(409, "Conflict", "An invitation is already pending for this email.", {
          code: "INVITATION_PENDING",
          errors: [{ path: "email", message: "An invitation is already pending for this email." }],
        });
      }

      const createdAt = now();
      const token = generateToken();
      let invitation: InvitationRecord;

      try {
        invitation = await deps.repository.create({
          organizationId: context.organizationId,
          email,
          role,
          tokenHash: hashToken(token),
          expiresAt: new Date(createdAt.getTime() + INVITATION_TTL_MS),
          invitedById: context.userId,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(409, "Conflict", "An invitation is already pending for this email.", {
            code: "INVITATION_PENDING",
            errors: [
              { path: "email", message: "An invitation is already pending for this email." },
            ],
          });
        }

        throw error;
      }

      try {
        await deps.mailer.send(
          buildInvitationEmail({
            to: email,
            organizationName: context.organizationName,
            role,
            url: `${baseUrl}/invitations/accept?token=${encodeURIComponent(token)}`,
          }),
        );
      } catch (error) {
        await deps.repository.deleteById(invitation.id).catch(() => undefined);

        deps.logger.info(
          {
            event: "invitation.email_failed",
            organizationId: context.organizationId,
            invitationId: invitation.id,
            errorName: error instanceof Error ? error.name : "UnknownError",
          },
          "Invitation event",
        );

        throw new AppError(
          502,
          "Bad Gateway",
          "The invitation email could not be sent. Try again.",
          { code: "EMAIL_DELIVERY_FAILED" },
        );
      }

      deps.logger.info(
        {
          event: "invitation.created",
          organizationId: context.organizationId,
          invitationId: invitation.id,
          role,
          actorId: context.userId,
        },
        "Invitation event",
      );
      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "invitation.created",
        entityType: "invitation",
        entityId: invitation.id,
        metadata: { role },
      });

      return invitation;
    },

    async getDetails(token) {
      const record = await deps.repository.findByTokenHash(hashToken(token));

      if (!record) {
        throw notFoundError();
      }

      assertOrganizationVisible(record);
      assertInvitationUsable(record, now());

      const user = await deps.repository.findUserByEmail(record.email);

      return {
        email: record.email,
        role: record.role,
        organizationName: record.organization.name,
        organizationSlug: record.organization.slug,
        expiresAt: record.expiresAt,
        status: "pending",
        hasAccount: user !== null && user.deletedAt === null,
      };
    },

    async accept(token, requestUserId, input) {
      const record = await deps.repository.findByTokenHash(hashToken(token));

      if (!record) {
        throw notFoundError();
      }

      assertOrganizationVisible(record);
      assertInvitationUsable(record, now());

      const existingUser = await deps.repository.findUserByEmail(record.email);

      if (existingUser && existingUser.deletedAt !== null) {
        throw new AppError(403, "Forbidden", "This account is disabled.", {
          code: "ACCOUNT_DISABLED",
        });
      }

      if (existingUser) {
        if (!requestUserId) {
          throw new AppError(401, "Unauthorized", "Sign in with the invited email to accept.", {
            code: "SIGN_IN_REQUIRED",
          });
        }

        const actor = await deps.repository.findUserById(requestUserId);

        if (!actor || actor.deletedAt !== null) {
          throw new AppError(401, "Unauthorized", "Authentication is required.", {
            code: "UNAUTHENTICATED",
          });
        }

        if (actor.email !== record.email) {
          throw new AppError(403, "Forbidden", "This invitation belongs to a different email.", {
            code: "INVITATION_EMAIL_MISMATCH",
          });
        }

        const accepted = await deps.repository.acceptForExistingUser({
          invitationId: record.id,
          organizationId: record.organizationId,
          userId: actor.id,
          role: record.role,
          now: now(),
        });

        if (!accepted) {
          throw new AppError(410, "Gone", "This invitation has already been accepted.", {
            code: "INVITATION_ALREADY_ACCEPTED",
          });
        }

        deps.logger.info(
          {
            event: "invitation.accepted",
            organizationId: record.organizationId,
            invitationId: record.id,
            userId: actor.id,
          },
          "Invitation event",
        );

        return accepted;
      }

      if (requestUserId) {
        throw new AppError(403, "Forbidden", "This invitation belongs to a different email.", {
          code: "INVITATION_EMAIL_MISMATCH",
        });
      }

      if (!input.password) {
        throw new AppError(
          400,
          "Bad Request",
          "Set a password to create an account and accept this invitation.",
          {
            code: "ACCOUNT_SETUP_REQUIRED",
            errors: [
              {
                path: "password",
                message: "Password must be at least 12 characters.",
              },
            ],
          },
        );
      }

      const passwordHash = await hashPassword(input.password);
      const accepted = await deps.repository.acceptForNewUser({
        invitationId: record.id,
        organizationId: record.organizationId,
        email: record.email,
        name: input.name,
        passwordHash,
        role: record.role,
        now: now(),
      });

      if (!accepted) {
        throw new AppError(410, "Gone", "This invitation has already been accepted.", {
          code: "INVITATION_ALREADY_ACCEPTED",
        });
      }

      deps.logger.info(
        {
          event: "invitation.accepted",
          organizationId: record.organizationId,
          invitationId: record.id,
          membershipId: accepted.membershipId,
        },
        "Invitation event",
      );

      return accepted;
    },

    async revoke(context, invitationId) {
      policy.authorize(context.role, "invitation:revoke");

      const record = await deps.repository.findById(context.tenant, invitationId);

      if (!record) {
        throw notFoundError();
      }

      if (record.acceptedAt !== null) {
        throw new AppError(409, "Conflict", "This invitation has already been accepted.", {
          code: "INVITATION_ALREADY_ACCEPTED",
        });
      }

      if (record.revokedAt !== null) {
        return;
      }

      const revoked = await deps.repository.revoke(context.tenant, record.id, now());

      if (revoked === 0) {
        throw notFoundError();
      }

      deps.logger.info(
        {
          event: "invitation.revoked",
          organizationId: context.organizationId,
          invitationId: record.id,
          actorId: context.userId,
        },
        "Invitation event",
      );
      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "invitation.revoked",
        entityType: "invitation",
        entityId: record.id,
        metadata: { role: record.role },
      });
    },
  };
}
