import { prisma } from "../../lib/prisma.js";
import { tenantWhere } from "../tenancy/tenant-context.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { Prisma } from "@prisma/client";

export interface ProjectRecord {
  id: string;
  name: string;
  key: string;
  description: string | null;
  archivedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectWithFavoriteRecord extends ProjectRecord {
  isFavorite: boolean;
}

export interface ProjectListFilters {
  archived: boolean | "all";
  favorite?: boolean;
}

export interface CreateProjectRecordInput {
  name: string;
  key: string;
  description: string | null;
}

export interface UpdateProjectRecordInput {
  name?: string;
  key?: string;
  description?: string | null;
}

export interface ProjectServiceRepository {
  list(
    tenant: TenantContext,
    userId: string,
    filters: ProjectListFilters,
  ): Promise<ProjectWithFavoriteRecord[]>;
  findById(
    tenant: TenantContext,
    projectId: string,
    userId: string,
  ): Promise<ProjectWithFavoriteRecord | null>;
  create(
    tenant: TenantContext,
    userId: string,
    input: CreateProjectRecordInput,
  ): Promise<ProjectRecord>;
  update(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    input: UpdateProjectRecordInput,
  ): Promise<ProjectWithFavoriteRecord | null>;
  setArchived(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    archivedAt: Date | null,
  ): Promise<ProjectWithFavoriteRecord | null>;
  setFavorite(
    tenant: TenantContext,
    projectId: string,
    userId: string,
    favorite: boolean,
  ): Promise<void>;
  softDelete(tenant: TenantContext, projectId: string): Promise<boolean>;
}

const projectSelect = {
  id: true,
  name: true,
  key: true,
  description: true,
  archivedAt: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectSelect;

function archivedFilter(archived: boolean | "all"): Prisma.ProjectWhereInput {
  if (archived === "all") {
    return {};
  }

  return { archivedAt: archived ? { not: null } : null };
}

async function findVisibleProject(
  tenant: TenantContext,
  projectId: string,
  userId: string,
): Promise<ProjectWithFavoriteRecord | null> {
  const project = await prisma.project.findFirst({
    where: {
      id: projectId,
      ...tenantWhere(tenant),
      deletedAt: null,
    },
    select: {
      ...projectSelect,
      favorites: {
        where: { userId },
        select: { userId: true },
      },
    },
  });

  if (!project) {
    return null;
  }

  const { favorites, ...record } = project;

  return { ...record, isFavorite: favorites.length > 0 };
}

export const projectServiceRepository: ProjectServiceRepository = {
  async list(tenant, userId, filters) {
    const projects = await prisma.project.findMany({
      where: {
        ...tenantWhere(tenant),
        deletedAt: null,
        ...archivedFilter(filters.archived),
        ...(filters.favorite === undefined
          ? {}
          : {
              favorites: filters.favorite ? { some: { userId } } : { none: { userId } },
            }),
      },
      orderBy: { createdAt: "desc" },
      select: {
        ...projectSelect,
        favorites: {
          where: { userId },
          select: { userId: true },
        },
      },
    });

    return projects.map(({ favorites, ...project }) => ({
      ...project,
      isFavorite: favorites.length > 0,
    }));
  },

  findById(tenant, projectId, userId) {
    return findVisibleProject(tenant, projectId, userId);
  },

  async create(tenant, userId, input) {
    const project = await prisma.project.create({
      data: {
        ...tenantWhere(tenant),
        name: input.name,
        key: input.key,
        description: input.description,
        createdById: userId,
      },
      select: projectSelect,
    });

    return project;
  },

  async update(tenant, projectId, userId, input) {
    const result = await prisma.project.updateMany({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.key !== undefined ? { key: input.key } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return findVisibleProject(tenant, projectId, userId);
  },

  async setArchived(tenant, projectId, userId, archivedAt) {
    const result = await prisma.project.updateMany({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: { archivedAt },
    });

    if (result.count === 0) {
      return null;
    }

    return findVisibleProject(tenant, projectId, userId);
  },

  async setFavorite(tenant, projectId, userId, favorite) {
    if (favorite) {
      await prisma.projectFavorite.upsert({
        where: { projectId_userId: { projectId, userId } },
        update: {},
        create: {
          projectId,
          userId,
        },
      });

      return;
    }

    await prisma.projectFavorite.deleteMany({
      where: {
        projectId,
        userId,
        project: tenantWhere(tenant),
      },
    });
  },

  async softDelete(tenant, projectId) {
    const result = await prisma.project.updateMany({
      where: {
        id: projectId,
        ...tenantWhere(tenant),
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });

    return result.count > 0;
  },
};
