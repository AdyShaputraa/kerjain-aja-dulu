import { describe, expect, it, vi } from "vitest";

import { createAuditService } from "../src/modules/audit/audit.service";
import { createRbacPolicy } from "../src/modules/rbac/rbac.policy";

import type { DomainEventPublisher } from "../src/lib/domain-events";
import type { AuditLogRecord, AuditServiceRepository } from "../src/modules/audit/audit.repository";
import type { AuthContext } from "../src/modules/tenancy/tenant.service";

const tenant = { organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e" };
const actorId = "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-01-01T00:00:00.000Z");

function context(role: AuthContext["role"] = "admin"): AuthContext {
  return {
    userId: actorId,
    membershipId: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    organizationId: tenant.organizationId,
    organizationName: "Acme",
    organizationSlug: "acme",
    role,
    tenant,
  };
}

function log(overrides: Partial<AuditLogRecord> = {}): AuditLogRecord {
  return {
    id: "8f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    actorId,
    actorName: "Admin",
    action: "membership.role_changed",
    entityType: "membership",
    entityId: "9f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
    metadata: { role: "admin" },
    ip: "127.0.0.1",
    userAgent: "vitest",
    createdAt: now,
    ...overrides,
  };
}

function setup(overrides: Partial<AuditServiceRepository> = {}) {
  const repository: AuditServiceRepository = {
    create: vi.fn(async (input) => log({ metadata: input.metadata })),
    list: vi.fn(async () => [log()]),
    ...overrides,
  };
  const events: DomainEventPublisher = { publish: vi.fn() };
  const service = createAuditService({
    repository,
    policy: createRbacPolicy(),
    events,
    now: () => now,
  });

  return { service, repository, events };
}

describe("audit service", () => {
  it("records an audit entry and strips sensitive metadata", async () => {
    const { service, repository, events } = setup();

    await service.record({
      organizationId: tenant.organizationId,
      actorId,
      action: "membership.role_changed",
      entityType: "membership",
      entityId: "target",
      metadata: {
        role: "admin",
        password: "secret",
        nested: {
          token: "abc",
          code: "123456",
          safe: "yes",
          deeper: { authorization: "Bearer x", note: "kept" },
          veryDeep: { a: { b: { c: true } } },
        },
        long: "x".repeat(600),
      },
      ip: "127.0.0.1",
      userAgent: "agent",
    });

    const input = (repository.create as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as {
      metadata: Record<string, unknown>;
    };

    expect(input.metadata).toMatchObject({
      role: "admin",
      nested: { safe: "yes", deeper: { note: "kept" }, veryDeep: { a: "[truncated]" } },
    });
    expect(JSON.stringify(input.metadata)).not.toContain("secret");
    expect(JSON.stringify(input.metadata)).not.toContain("abc");
    expect(JSON.stringify(input.metadata)).not.toContain("123456");
    expect(String(input.metadata["long"])).toHaveLength(501);
    expect(events.publish).toHaveBeenCalledWith(
      expect.objectContaining({ name: "audit.recorded" }),
    );
  });

  it("truncates IP and user agent values", async () => {
    const { service, repository } = setup();

    await service.record({
      organizationId: tenant.organizationId,
      actorId,
      action: "auth.2fa.enabled",
      entityType: "user",
      ip: "1".repeat(300),
      userAgent: "u".repeat(400),
    });

    const input = (repository.create as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as {
      ip: string;
      userAgent: string;
    };

    expect(input.ip).toHaveLength(200);
    expect(input.userAgent).toHaveLength(300);
  });

  it("lists logs for admins and owners only", async () => {
    const { service, repository } = setup();

    const page = await service.list(context("owner"), { limit: 25 });

    expect(page.logs).toHaveLength(1);
    expect(page.logs[0]?.metadata).toEqual({ role: "admin" });
    expect(repository.list).toHaveBeenCalledWith(tenant, { limit: 25 }, undefined);

    await expect(service.list(context("member"), { limit: 25 })).rejects.toMatchObject({
      status: 403,
    });
    await expect(service.list(context("viewer"), { limit: 25 })).rejects.toMatchObject({
      status: 403,
    });
  });

  it("paginates results and rejects invalid cursors", async () => {
    const { service } = setup({
      list: vi.fn(async () => [log({ id: "a" }), log({ id: "b" }), log({ id: "c" })]),
    });

    const page = await service.list(context(), { limit: 1 });

    expect(page.logs).toHaveLength(1);
    expect(page.nextCursor).not.toBeNull();

    await expect(
      service.list(context(), { limit: 10, cursor: "not-a-cursor" }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_CURSOR" });
  });
});
