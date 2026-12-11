import { prisma } from "../src/lib/prisma.js";
import { createUser, findUserByEmail } from "../src/modules/auth/auth.repository.js";
import { hashPassword } from "../src/modules/auth/password.service.js";
import { ensureMembership } from "../src/modules/memberships/membership.repository.js";
import {
  ensureOrganization,
  findOrganizationBySlug,
} from "../src/modules/organizations/organization.repository.js";
import { createTenantContext } from "../src/modules/tenancy/tenant-context.js";

export interface SeedBaseOrganizationInput {
  organizationName: string;
  organizationSlug: string;
  allowedEmailDomains?: string[];
  ownerEmail: string;
  ownerName: string;
  ownerPassword: string;
}

export interface SeedBaseOrganizationResult {
  organizationId: string;
  organizationSlug: string;
  ownerId: string;
  ownerEmail: string;
  ownerCreated: boolean;
}

export async function seedBaseOrganization(
  input: SeedBaseOrganizationInput,
): Promise<SeedBaseOrganizationResult> {
  const organization = await ensureOrganization({
    name: input.organizationName,
    slug: input.organizationSlug,
    allowedEmailDomains: input.allowedEmailDomains ?? [],
  });

  let owner = await findUserByEmail(input.ownerEmail);
  const ownerCreated = !owner;

  if (!owner) {
    owner = await createUser({
      email: input.ownerEmail,
      name: input.ownerName,
      passwordHash: await hashPassword(input.ownerPassword),
    });
  }

  await ensureMembership(createTenantContext({ organizationId: organization.id }), {
    userId: owner.id,
    role: "owner",
    status: "active",
  });

  return {
    organizationId: organization.id,
    organizationSlug: organization.slug,
    ownerId: owner.id,
    ownerEmail: owner.email,
    ownerCreated,
  };
}

export async function resetBaseOrganization(slug: string): Promise<boolean> {
  const organization = await findOrganizationBySlug(slug);

  if (!organization) {
    return false;
  }

  await prisma.organization.delete({
    where: {
      id: organization.id,
    },
  });

  return true;
}
