import {
  projectAccessParamsSchema,
  projectParamsSchema,
  setProjectAccessRequestSchema,
} from "../../lib/contracts/projects.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ProjectAccessService } from "./project-access.service.js";
import type { Request, Response } from "express";

export interface ProjectAccessController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  set(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createProjectAccessController(
  service: ProjectAccessService,
): ProjectAccessController {
  return {
    async list(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const members = await service.list(context, projectId);

      response.status(200).json({ members });
    },

    async set(context, request, response) {
      const { projectId, userId } = projectAccessParamsSchema.parse(request.params);
      const input = setProjectAccessRequestSchema.parse(request.body);
      const member = await service.set(context, projectId, userId, input.role);

      response.status(200).json({ member });
    },

    async remove(context, request, response) {
      const { projectId, userId } = projectAccessParamsSchema.parse(request.params);

      await service.remove(context, projectId, userId);

      response.status(204).send();
    },
  };
}
