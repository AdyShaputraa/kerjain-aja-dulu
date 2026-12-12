import { describe, expect, it, vi } from "vitest";

import {
  createOrganizationService,
  normalizeEmailDomains,
  normalizeSlug,
} from "../src/modules/organizations/organization.service";

import type { Organization } from "@prisma/client";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const context = {
  userId: "user-owner",
  membershipId: "membership-owner",
  organizationId: tenant.organizationId,
  organizationName: "Acme",
  organizationSlug: "acme",
  role: "owner" as const,
  tenant,
};

function organization(overrides: Partial<Organization> = {}): Organization {
  return {
    id: tenant.organizationId,
    name: "Acme",
    slug: "acme",
    allowedEmailDomains: ["example.com"],
    defaultRole: "member",
    timezone: "UTC",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    deletedAt: null,
    ...overrides,
  };
}

describe("organization service", () => {
  it("normalizes organization slugs", () => {
    expect(normalizeSlug("  Kerjain Aja Dulu  ")).toBe("kerjain-aja-dulu");
    expect(normalizeSlug("ACME, Inc.")).toBe("acme-inc");
    expect(normalizeSlug("--already--normalized--")).toBe("already-normalized");
  });

  it("normalizes, deduplicates, and filters email domains", () => {
    expect(normalizeEmailDomains(["Example.com", " example.com ", "", "internal.co.id"])).toEqual([
      "example.com",
      "internal.co.id",
    ]);
  });

  it("reads the current organization", async () => {
    const repository = {
      findById: vi.fn(async () => organization()),
      update: vi.fn(),
    };
    const service = createOrganizationService({ repository });

    await expect(service.getCurrent(context)).resolves.toMatchObject({ slug: "acme" });
    expect(repository.findById).toHaveBeenCalledWith(tenant.organizationId);
  });

  it("returns 404 when the organization is missing", async () => {
    const service = createOrganizationService({
      repository: {
        findById: vi.fn(async () => null),
        update: vi.fn(),
      },
    });

    await expect(service.getCurrent(context)).rejects.toMatchObject({ status: 404 });
  });

  it("only lets owners update organization settings", async () => {
    const repository = {
      findById: vi.fn(async () => organization()),
      update: vi.fn(),
    };
    const service = createOrganizationService({ repository });

    await expect(
      service.updateCurrent({ ...context, role: "admin" }, { name: "Renamed" }),
    ).rejects.toMatchObject({ status: 403 });
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("normalizes settings and logs the update", async () => {
    const repository = {
      findById: vi.fn(async () => organization()),
      update: vi.fn(async (_id, input) => organization({ ...input })),
    };
    const logger = { info: vi.fn() };
    const service = createOrganizationService({ repository, logger });

    const updated = await service.updateCurrent(context, {
      name: "  Acme Baru  ",
      slug: "acme-baru",
      allowedEmailDomains: ["Example.com", "example.com", "internal.co.id"],
      defaultRole: "viewer",
    });

    expect(repository.update).toHaveBeenCalledWith(tenant.organizationId, {
      name: "Acme Baru",
      slug: "acme-baru",
      allowedEmailDomains: ["example.com", "internal.co.id"],
      defaultRole: "viewer",
    });
    expect(updated.name).toBe("Acme Baru");
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "organization.updated" }),
      expect.any(String),
    );
  });

  it("maps duplicate slugs to a 409 problem", async () => {
    const repository = {
      findById: vi.fn(async () => organization()),
      update: vi.fn(async () => {
        throw Object.assign(new Error("unique constraint"), { code: "P2002" });
      }),
    };
    const service = createOrganizationService({ repository });

    await expect(service.updateCurrent(context, { slug: "taken" })).rejects.toMatchObject({
      status: 409,
      code: "SLUG_TAKEN",
    });
  });

  it("rethrows unexpected database errors", async () => {
    const repository = {
      findById: vi.fn(async () => organization()),
      update: vi.fn(async () => {
        throw new Error("database offline");
      }),
    };
    const service = createOrganizationService({ repository });

    await expect(service.updateCurrent(context, { name: "Renamed" })).rejects.toThrow(
      "database offline",
    );
  });
});
