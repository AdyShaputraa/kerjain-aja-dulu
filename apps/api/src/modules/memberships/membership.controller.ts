import { AppError } from "../../lib/app-error.js";
import { updateMemberRoleRequestSchema } from "../../lib/contracts/organizations.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { MembershipService } from "./membership.service.js";
import type { Request, Response } from "express";

function readMembershipId(request: Request): string {
  const id = request.params["membershipId"];

  if (typeof id !== "string" || id.length === 0) {
    throw new AppError(400, "Bad Request", "A membership id is required.", {
      code: "INVALID_MEMBERSHIP_ID",
    });
  }

  return id;
}

export interface MembershipController {
  list(context: AuthContext, response: Response): Promise<void>;
  updateRole(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createMembershipController(service: MembershipService): MembershipController {
  return {
    async list(context, response) {
      const members = await service.list(context);

      response.status(200).json({ members });
    },

    async updateRole(context, request, response) {
      const input = updateMemberRoleRequestSchema.parse(request.body);
      const member = await service.updateRole(context, readMembershipId(request), input.role);

      response.status(200).json({ member });
    },

    async remove(context, request, response) {
      await service.remove(context, readMembershipId(request));

      response.status(204).send();
    },
  };
}
