import { AppError } from "../../lib/app-error.js";
import {
  acceptInvitationRequestSchema,
  createInvitationRequestSchema,
} from "../../lib/contracts/organizations.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { InvitationService, InvitationRecord } from "./invitation.service.js";
import type { Request, Response } from "express";

function publicInvitation(record: InvitationRecord) {
  return {
    id: record.id,
    email: record.email,
    role: record.role,
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
  };
}

function readPathParam(request: Request, name: string): string {
  const value = request.params[name];

  if (typeof value !== "string" || value.length === 0) {
    throw new AppError(400, "Bad Request", "A valid path parameter is required.", {
      code: "INVALID_PATH_PARAMETER",
    });
  }

  return value;
}

export interface InvitationController {
  list(context: AuthContext, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  getDetails(request: Request, response: Response): Promise<void>;
  accept(request: Request, response: Response): Promise<void>;
  revoke(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export interface InvitationControllerOptions {
  resolveOptionalUserId?: (request: Request) => Promise<string | null>;
}

export function createInvitationController(
  service: InvitationService,
  options: InvitationControllerOptions = {},
): InvitationController {
  const resolveOptionalUserId = options.resolveOptionalUserId ?? (() => Promise.resolve(null));

  return {
    async list(context, response) {
      const invitations = await service.list(context);

      response.status(200).json({ invitations: invitations.map(publicInvitation) });
    },

    async create(context, request, response) {
      const input = createInvitationRequestSchema.parse(request.body);
      const invitation = await service.create(context, input);

      response.status(201).json({ invitation: publicInvitation(invitation) });
    },

    async getDetails(request, response) {
      const details = await service.getDetails(readPathParam(request, "token"));

      response.status(200).json(details);
    },

    async accept(request, response) {
      const input = acceptInvitationRequestSchema.parse(request.body ?? {});
      const userId = await resolveOptionalUserId(request);
      const accepted = await service.accept(readPathParam(request, "token"), userId, input);

      response.status(200).json({
        status: "accepted",
        organizationId: accepted.organizationId,
        membershipId: accepted.membershipId,
        role: accepted.role,
        email: accepted.email,
      });
    },

    async revoke(context, request, response) {
      await service.revoke(context, readPathParam(request, "invitationId"));

      response.status(204).send();
    },
  };
}
