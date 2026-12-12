import { prisma } from "../../lib/prisma.js";

import { normalizeEmailDomains, normalizeSlug } from "./organization.service.js";

export interface EnsureOrganizationInput {
  name: string;
  slug: string;
  allowedEmailDomains?: string[];
}

export async function ensureOrganization(input: EnsureOrganizationInput) {
  const slug = normalizeSlug(input.slug);
  const allowedEmailDomains = normalizeEmailDomains(input.allowedEmailDomains ?? []);

  return prisma.organization.upsert({
    where: {
      slug,
    },
    update: {
      name: input.name,
      allowedEmailDomains,
    },
    create: {
      name: input.name,
      slug,
      allowedEmailDomains,
    },
  });
}

export async function findOrganizationBySlug(slug: string) {
  return prisma.organization.findUnique({
    where: {
      slug: normalizeSlug(slug),
    },
  });
}

export async function findOrganizationById(id: string) {
  return prisma.organization.findFirst({
    where: {
      id,
      deletedAt: null,
    },
  });
}

export interface UpdateOrganizationRecordInput {
  name?: string;
  slug?: string;
  allowedEmailDomains?: string[];
  defaultRole?: "admin" | "member" | "viewer";
}

export async function updateOrganization(id: string, input: UpdateOrganizationRecordInput) {
  return prisma.organization.update({
    where: {
      id,
    },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: normalizeSlug(input.slug) } : {}),
      ...(input.allowedEmailDomains !== undefined
        ? { allowedEmailDomains: normalizeEmailDomains(input.allowedEmailDomains) }
        : {}),
      ...(input.defaultRole !== undefined ? { defaultRole: input.defaultRole } : {}),
    },
  });
}
