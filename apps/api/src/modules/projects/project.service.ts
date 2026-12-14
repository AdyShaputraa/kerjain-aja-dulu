import { AppError } from "../../lib/app-error.js";
import { createRbacPolicy, type RbacPolicy } from "../rbac/rbac.policy.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { JsonCache } from "../../lib/cache.js";
import type {
  CreateProjectRequest,
  FavoriteProjectRequest,
  UpdateProjectRequest,
} from "../../lib/contracts/projects.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { AuditWriter } from "../audit/audit.service.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  CreateProjectRecordInput,
  ProjectListFilters,
  ProjectRecord,
  ProjectServiceRepository,
  ProjectWithFavoriteRecord,
  UpdateProjectRecordInput,
} from "./project.repository.js";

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
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  audit?: AuditWriter;
  cache?: JsonCache;
  cacheTtlSeconds?: number;
  policy?: RbacPolicy;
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
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  function rehydrateProjects(value: unknown): ProjectWithFavoriteRecord[] | null {
    if (!Array.isArray(value)) {
      return null;
    }

    return value.map((entry) => {
      const project = entry as ProjectWithFavoriteRecord;

      return {
        ...project,
        archivedAt:
          project.archivedAt === null || project.archivedAt === undefined
            ? null
            : new Date(project.archivedAt),
        createdAt: new Date(project.createdAt),
        updatedAt: new Date(project.updatedAt),
      };
    });
  }

  async function loadProject(
    context: AuthContext,
    projectId: string,
  ): Promise<ProjectWithFavoriteRecord> {
    return requireTenantResource(
      await deps.repository.findById(context.tenant, projectId, context.userId),
    );
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    project: ProjectRecord,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? project.updatedAt;

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: project.id,
        version: version.toISOString(),
        ...extra,
      },
      dedupeKey: `${name}:${project.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  return {
    async list(context, filters) {
      policy.authorize(context.role, "project:read");

      const cacheTtlSeconds = deps.cacheTtlSeconds ?? 0;
      const favorite = filters.favorite === undefined ? "all" : String(filters.favorite);
      const cacheKey = `projects:list:${context.organizationId}:${context.userId}:${String(filters.archived)}:${favorite}`;

      if (deps.cache && cacheTtlSeconds > 0) {
        const cached = rehydrateProjects(await deps.cache.get<unknown>(cacheKey));

        if (cached) {
          return cached;
        }
      }

      const projects = await deps.repository.list(context.tenant, context.userId, filters);

      if (deps.cache && cacheTtlSeconds > 0) {
        await deps.cache.set(cacheKey, projects, cacheTtlSeconds);
      }

      return projects;
    },

    async get(context, projectId) {
      await deps.authorizer.authorize(context, projectId, "project:read");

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

      publishEvent("project.created", context, project, { key: project.key }, project.createdAt);

      return { ...project, isFavorite: false };
    },

    async update(context, projectId, input) {
      await deps.authorizer.authorize(context, projectId, "project:update");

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

      publishEvent("project.updated", context, updated, { fields: Object.keys(record) });

      return updated;
    },

    async archive(context, projectId, archived) {
      await deps.authorizer.authorize(context, projectId, "project:update");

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

      publishEvent("project.archived", context, project, { archived });

      return project;
    },

    async favorite(context, projectId, input) {
      await deps.authorizer.authorize(context, projectId, "project:read");

      const current = await loadProject(context, projectId);

      if (current.isFavorite === input.favorite) {
        return current;
      }

      await deps.repository.setFavorite(context.tenant, projectId, context.userId, input.favorite);

      const project = { ...current, isFavorite: input.favorite };

      publishEvent("project.favorited", context, project, { favorite: input.favorite }, now());

      return project;
    },

    async remove(context, projectId) {
      await deps.authorizer.authorize(context, projectId, "project:delete");

      const current = await loadProject(context, projectId);
      const deleted = await deps.repository.softDelete(context.tenant, projectId);

      if (!deleted) {
        requireTenantResource(null);
      }

      publishEvent("project.deleted", context, current);
      await deps.audit?.record({
        organizationId: context.organizationId,
        actorId: context.userId,
        action: "project.deleted",
        entityType: "project",
        entityId: current.id,
        metadata: { name: current.name, key: current.key },
      });
    },
  };
}
