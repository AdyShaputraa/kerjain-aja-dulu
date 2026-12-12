import {
  archiveProjectRequestSchema,
  createProjectRequestSchema,
  favoriteProjectRequestSchema,
  listProjectsQuerySchema,
  projectParamsSchema,
  updateProjectRequestSchema,
} from "../../lib/contracts/projects.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { ProjectWithFavoriteRecord } from "./project.repository.js";
import type { ProjectService } from "./project.service.js";
import type { Request, Response } from "express";

function publicProject(project: ProjectWithFavoriteRecord) {
  return {
    id: project.id,
    name: project.name,
    key: project.key,
    description: project.description,
    archivedAt: project.archivedAt?.toISOString() ?? null,
    isFavorite: project.isFavorite,
    createdById: project.createdById,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

export interface ProjectController {
  list(context: AuthContext, request: Request, response: Response): Promise<void>;
  get(context: AuthContext, request: Request, response: Response): Promise<void>;
  create(context: AuthContext, request: Request, response: Response): Promise<void>;
  update(context: AuthContext, request: Request, response: Response): Promise<void>;
  archive(context: AuthContext, request: Request, response: Response): Promise<void>;
  favorite(context: AuthContext, request: Request, response: Response): Promise<void>;
  remove(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createProjectController(service: ProjectService): ProjectController {
  return {
    async list(context, request, response) {
      const query = listProjectsQuerySchema.parse(request.query);
      const projects = await service.list(context, {
        archived: query.archived === "all" ? "all" : query.archived === "true",
        ...(query.favorite === undefined ? {} : { favorite: query.favorite === "true" }),
      });

      response.status(200).json({ projects: projects.map(publicProject) });
    },

    async get(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const project = await service.get(context, projectId);

      response.status(200).json({ project: publicProject(project) });
    },

    async create(context, request, response) {
      const input = createProjectRequestSchema.parse(request.body);
      const project = await service.create(context, input);

      response.status(201).json({ project: publicProject(project) });
    },

    async update(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const input = updateProjectRequestSchema.parse(request.body);
      const project = await service.update(context, projectId, input);

      response.status(200).json({ project: publicProject(project) });
    },

    async archive(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const input = archiveProjectRequestSchema.parse(request.body ?? {});
      const project = await service.archive(context, projectId, input.archived);

      response.status(200).json({ project: publicProject(project) });
    },

    async favorite(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);
      const input = favoriteProjectRequestSchema.parse(request.body);
      const project = await service.favorite(context, projectId, input);

      response.status(200).json({ project: publicProject(project) });
    },

    async remove(context, request, response) {
      const { projectId } = projectParamsSchema.parse(request.params);

      await service.remove(context, projectId);

      response.status(204).send();
    },
  };
}
