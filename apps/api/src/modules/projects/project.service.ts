import { AppError } from "../../lib/app-error.js";
import { createRbacPolicy, type RbacPolicy } from "../rbac/rbac.policy.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CreateProjectRequest,
  FavoriteProjectRequest,
  UpdateProjectRequest,
} from "../../lib/contracts/projects.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CreateProjectRecordInput,
  ProjectListFilters,
  ProjectRecord,
  ProjectServiceRepository,
  ProjectWithFavoriteRecord,
  UpdateProjectRecordInput,
} from "./project.repository.js";
import type { Logger } from "pino";

export function normalizeProjectKey(value: string): string {
  return value.trim().toUpperCase();
}

function normalizeOptionalText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value?.trim() ?? "";

  return trimmed.length > 0 ? trimmed : null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

export interface ProjectServiceDeps {
  repository: ProjectServiceRepository;
  policy?: RbacPolicy;
  logger?: Pick<Logger, "info">;
  now?: () => Date;
}

export interface ProjectService {
  list(context: AuthContext, filters: ProjectListFilters): Promise<ProjectWithFavoriteRecord[]>;
  get(context: AuthContext, projectId: string): Promise<ProjectWithFavoriteRecord>;
  create(context: AuthContext, input: CreateProjectRequest): Promise<ProjectWithFavoriteRecord>;
  update(
    context: AuthContext,
    projectId: string,
    input: UpdateProjectRequest,
  ): Promise<ProjectWithFavoriteRecord>;
  archive(
    context: AuthContext,
    projectId: string,
    archived: boolean,
  ): Promise<ProjectWithFavoriteRecord>;
  favorite(
    context: AuthContext,
    projectId: string,
    input: FavoriteProjectRequest,
  ): Promise<ProjectWithFavoriteRecord>;
  remove(context: AuthContext, projectId: string): Promise<void>;
}

export function createProjectService(deps: ProjectServiceDeps): ProjectService {
  const policy = deps.policy ?? createRbacPolicy();
  const logger = deps.logger;
  const now = deps.now ?? (() => new Date());

  async function loadProject(
    context: AuthContext,
    projectId: string,
  ): Promise<ProjectWithFavoriteRecord> {
    return requireTenantResource(
      await deps.repository.findById(context.tenant, projectId, context.userId),
    );
  }

  function logEvent(
    event: string,
    context: AuthContext,
    project: ProjectRecord,
    extra: Record<string, unknown> = {},
  ): void {
    logger?.info(
      {
        event,
        organizationId: context.tenant.organizationId,
        projectId: project.id,
        actorId: context.userId,
        ...extra,
      },
      "Project event",
    );
  }

  return {
    async list(context, filters) {
      policy.authorize(context.role, "project:read");

      return deps.repository.list(context.tenant, context.userId, filters);
    },

    async get(context, projectId) {
      policy.authorize(context.role, "project:read");

      return loadProject(context, projectId);
    },

    async create(context, input) {
      policy.authorize(context.role, "project:create");

      const record: CreateProjectRecordInput = {
        name: input.name,
        key: normalizeProjectKey(input.key),
        description: normalizeOptionalText(input.description) ?? null,
      };

      let project: ProjectRecord;

      try {
        project = await deps.repository.create(context.tenant, context.userId, record);
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(409, "Conflict", "This project key is already in use.", {
            code: "PROJECT_KEY_TAKEN",
            errors: [{ path: "key", message: "This project key is already in use." }],
          });
        }

        throw error;
      }

      logEvent("project.created", context, project, { key: project.key });

      return { ...project, isFavorite: false };
    },

    async update(context, projectId, input) {
      policy.authorize(context.role, "project:update");

      await loadProject(context, projectId);

      const record: UpdateProjectRecordInput = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.key !== undefined ? { key: normalizeProjectKey(input.key) } : {}),
        ...(input.description !== undefined
          ? { description: normalizeOptionalText(input.description) ?? null }
          : {}),
      };

      let project: ProjectWithFavoriteRecord | null;

      try {
        project = await deps.repository.update(context.tenant, projectId, context.userId, record);
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AppError(409, "Conflict", "This project key is already in use.", {
            code: "PROJECT_KEY_TAKEN",
            errors: [{ path: "key", message: "This project key is already in use." }],
          });
        }

        throw error;
      }

      const updated = requireTenantResource(project);

      logEvent("project.updated", context, updated, { fields: Object.keys(record) });

      return updated;
    },

    async archive(context, projectId, archived) {
      policy.authorize(context.role, "project:update");

      const current = await loadProject(context, projectId);

      if (archived === (current.archivedAt !== null)) {
        return current;
      }

      const project = requireTenantResource(
        await deps.repository.setArchived(
          context.tenant,
          projectId,
          context.userId,
          archived ? now() : null,
        ),
      );

      logEvent("project.archived", context, project, { archived });

      return project;
    },

    async favorite(context, projectId, input) {
      policy.authorize(context.role, "project:read");

      const current = await loadProject(context, projectId);

      if (current.isFavorite === input.favorite) {
        return current;
      }

      await deps.repository.setFavorite(context.tenant, projectId, context.userId, input.favorite);

      const project = { ...current, isFavorite: input.favorite };

      logEvent("project.favorited", context, project, { favorite: input.favorite });

      return project;
    },

    async remove(context, projectId) {
      policy.authorize(context.role, "project:delete");

      const current = await loadProject(context, projectId);
      const deleted = await deps.repository.softDelete(context.tenant, projectId);

      if (!deleted) {
        requireTenantResource(null);
      }

      logEvent("project.deleted", context, current);
    },
  };
}
