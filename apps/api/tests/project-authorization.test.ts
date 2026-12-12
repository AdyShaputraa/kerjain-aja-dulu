import { describe, expect, it, vi } from "vitest";

import { createProjectAuthorizer } from "../src/modules/rbac/project-authorization";
import { createRbacPolicy } from "../src/modules/rbac/rbac.policy";

import type { ProjectRbacRepository } from "../src/modules/rbac/rbac.repository";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const projectId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const userId = "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function repository(overrides: Partial<ProjectRbacRepository> = {}): ProjectRbacRepository {
  return {
    findProject: vi.fn(async () => ({ id: projectId })),
    findOrganizationMembership: vi.fn(async () => ({
      id: "membership",
      userId,
      role: "member" as const,
      status: "active" as const,
    })),
    findProjectMembership: vi.fn(async () => null),
    upsertProjectMembership: vi.fn(),
    deleteProjectMembership: vi.fn(),
    ...overrides,
  };
}

const policy = createRbacPolicy();

describe("project authorizer", () => {
  it("demotes members with a project override and blocks updates", async () => {
    const authorizer = createProjectAuthorizer({
      repository: repository({
        findProjectMembership: vi.fn(async () => ({ projectId, userId, role: "viewer" as const })),
      }),
      policy,
    });
    const actor = { userId, role: "member" as const, tenant };

    await expect(authorizer.resolve(actor, projectId)).resolves.toMatchObject({
      effective: { role: "viewer", source: "project_override" },
    });
    await expect(authorizer.authorize(actor, projectId, "content:update")).rejects.toMatchObject({
      status: 403,
    });
    await expect(authorizer.authorize(actor, projectId, "content:read")).resolves.toMatchObject({
      effective: { role: "viewer" },
    });
  });

  it("keeps admin and owner bypass above overrides", async () => {
    const authorizer = createProjectAuthorizer({
      repository: repository({
        findProjectMembership: vi.fn(async () => ({ projectId, userId, role: "viewer" as const })),
      }),
      policy,
    });

    await expect(
      authorizer.authorize({ userId, role: "admin", tenant }, projectId, "project:delete"),
    ).resolves.toMatchObject({ effective: { role: "admin", source: "admin_bypass" } });
    await expect(
      authorizer.authorize({ userId, role: "owner", tenant }, projectId, "organization:update"),
    ).resolves.toMatchObject({ effective: { role: "owner", source: "admin_bypass" } });
  });

  it("returns 404 for a missing or foreign project", async () => {
    const authorizer = createProjectAuthorizer({
      repository: repository({ findProject: vi.fn(async () => null) }),
      policy,
    });

    await expect(
      authorizer.authorize({ userId, role: "owner", tenant }, projectId, "project:read"),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("denies viewers write actions", async () => {
    const authorizer = createProjectAuthorizer({ repository: repository(), policy });
    const actor = { userId, role: "viewer" as const, tenant };

    await expect(authorizer.authorize(actor, projectId, "project:update")).rejects.toMatchObject({
      status: 403,
    });
  });
});
