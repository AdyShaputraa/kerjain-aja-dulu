import { updateOrganizationRequestSchema } from "../../lib/contracts/organizations.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { OrganizationService } from "./organization.service.js";
import type { Organization } from "@prisma/client";
import type { Request, Response } from "express";

function publicOrganization(organization: Organization) {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    allowedEmailDomains: organization.allowedEmailDomains,
    defaultRole: organization.defaultRole,
    timezone: organization.timezone,
    createdAt: organization.createdAt,
    updatedAt: organization.updatedAt,
  };
}

export interface OrganizationController {
  getCurrent(context: AuthContext, response: Response): Promise<void>;
  updateCurrent(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createOrganizationController(service: OrganizationService): OrganizationController {
  return {
    async getCurrent(context, response) {
      const organization = await service.getCurrent(context);

      response.status(200).json({ organization: publicOrganization(organization) });
    },

    async updateCurrent(context, request, response) {
      const input = updateOrganizationRequestSchema.parse(request.body);
      const organization = await service.updateCurrent(context, input);

      response.status(200).json({ organization: publicOrganization(organization) });
    },
  };
}
