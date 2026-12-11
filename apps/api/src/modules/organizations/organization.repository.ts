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
