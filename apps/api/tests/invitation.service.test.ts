import { describe, expect, it, vi } from "vitest";

import { hashToken } from "../src/lib/tokens";
import {
  INVITATION_TTL_MS,
  assertCanInviteRole,
  assertInvitationUsable,
  createInvitationService,
  normalizeInvitationEmail,
} from "../src/modules/invitations/invitation.service";

import type { MailMessage } from "../src/lib/mailer";
import type {
  InvitationServiceRepository,
  InvitationWithOrganizationRecord,
} from "../src/modules/invitations/invitation.repository";
import type { InvitationRecord } from "../src/modules/invitations/invitation.service";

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
const now = new Date("2026-06-01T00:00:00Z");
const inviteToken = "invite-token";
const inviteTokenHash = hashToken(inviteToken);

function invitation(overrides: Partial<InvitationRecord> = {}): InvitationRecord {
  return {
    id: "invitation-1",
    organizationId: tenant.organizationId,
    email: "invitee@example.com",
    role: "member",
    tokenHash: inviteTokenHash,
    expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
    acceptedAt: null,
    revokedAt: null,
    createdAt: now,
    ...overrides,
  };
}

function withOrganization(
  record: InvitationRecord,
  deletedAt: Date | null = null,
): InvitationWithOrganizationRecord {
  return {
    ...record,
    organization: {
      name: "Acme",
      slug: "acme",
      deletedAt,
    },
  };
}

function fakeRepository(record: InvitationRecord | null = invitation()) {
  const records = record ? [record] : [];
  const repository: InvitationServiceRepository = {
    create: vi.fn(async (input) => {
      const created = invitation({
        organizationId: input.organizationId,
        email: input.email,
        role: input.role,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      });

      records.push(created);

      return created;
    }),
    deleteById: vi.fn(async (id) => {
      const index = records.findIndex((entry) => entry.id === id);

      if (index >= 0) {
        records.splice(index, 1);
      }
    }),
    findByTokenHash: vi.fn(async (tokenHash) => {
      const found = records.find((entry) => entry.tokenHash === tokenHash);

      return found ? withOrganization(found) : null;
    }),
    findById: vi.fn(async (_tenant, id) => records.find((entry) => entry.id === id) ?? null),
    listPending: vi.fn(async () => records),
    revoke: vi.fn(async (_tenant, id, revokedAt) => {
      const found = records.find((entry) => entry.id === id);

      if (!found) {
        return 0;
      }

      found.revokedAt = revokedAt;

      return 1;
    }),
    findActiveMembershipByEmail: vi.fn(async () => null),
    findPendingByEmail: vi.fn(async () => null),
    findUserByEmail: vi.fn(async () => null),
    findUserById: vi.fn(async () => null),
    acceptForExistingUser: vi.fn(async (input) => {
      const found = records.find((entry) => entry.id === input.invitationId);

      if (!found) {
        return null;
      }

      found.acceptedAt = input.now;

      return {
        invitationId: found.id,
        membershipId: "membership-invitee",
        role: found.role,
        email: found.email,
        organizationId: found.organizationId,
      };
    }),
    acceptForNewUser: vi.fn(async (input) => {
      const found = records.find((entry) => entry.id === input.invitationId);

      if (!found) {
        return null;
      }

      found.acceptedAt = input.now;

      return {
        invitationId: found.id,
        membershipId: "membership-invitee",
        role: found.role,
        email: found.email,
        organizationId: found.organizationId,
      };
    }),
  };

  return { repository, records };
}

function fakeMailer(shouldFail = false) {
  const messages: MailMessage[] = [];

  return {
    messages,
    mailer: {
      async send(message: MailMessage): Promise<void> {
        if (shouldFail) {
          throw new Error("smtp down");
        }

        messages.push(message);
      },
    },
  };
}

function buildService(repository: InvitationServiceRepository, mailer = fakeMailer()) {
  return {
    mailer,
    service: createInvitationService({
      repository,
      mailer: mailer.mailer,
      logger: { info: vi.fn() },
      appUrl: "http://localhost:3000",
      now: () => now,
      generateToken: () => "invite-token",
    }),
  };
}

describe("invitation guards", () => {
  it("normalizes email addresses", () => {
    expect(normalizeInvitationEmail("  Member@Example.COM ")).toBe("member@example.com");
  });

  it("allows owners to invite any role and admins only member/viewer", () => {
    expect(() => assertCanInviteRole("owner", "owner")).not.toThrow();
    expect(() => assertCanInviteRole("owner", "admin")).not.toThrow();
    expect(() => assertCanInviteRole("admin", "member")).not.toThrow();
    expect(() => assertCanInviteRole("admin", "viewer")).not.toThrow();
    expect(() => assertCanInviteRole("admin", "admin")).toThrow();
    expect(() => assertCanInviteRole("admin", "owner")).toThrow();
    expect(() => assertCanInviteRole("member", "viewer")).toThrow();
  });

  it("rejects accepted, revoked, and expired invitations", () => {
    expect(() => assertInvitationUsable(invitation({ acceptedAt: now }), now)).toThrowError(
      expect.objectContaining({ code: "INVITATION_ALREADY_ACCEPTED" }),
    );
    expect(() => assertInvitationUsable(invitation({ revokedAt: now }), now)).toThrowError(
      expect.objectContaining({ code: "INVITATION_REVOKED" }),
    );
    expect(() => assertInvitationUsable(invitation({ expiresAt: now }), now)).toThrowError(
      expect.objectContaining({ code: "INVITATION_EXPIRED" }),
    );
  });
});

describe("invitation service", () => {
  it("creates a pending invitation and emails a one-time link", async () => {
    const { repository } = fakeRepository();
    const { service, mailer } = buildService(repository);

    const created = await service.create(context, {
      email: "Invitee@Example.com",
      role: "member",
    });

    expect(created.email).toBe("invitee@example.com");
    expect(created.tokenHash).toBe(inviteTokenHash);
    expect(created.expiresAt.getTime()).toBe(now.getTime() + INVITATION_TTL_MS);
    expect(mailer.messages[0]?.to).toBe("invitee@example.com");
    expect(mailer.messages[0]?.text).toContain(
      "http://localhost:3000/invitations/accept?token=invite-token",
    );
    expect(mailer.messages[0]?.text).not.toContain(inviteTokenHash);
  });

  it("rejects invitations for existing members and duplicate pending invites", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.findActiveMembershipByEmail).mockResolvedValueOnce({
      id: "membership-existing",
    });

    await expect(
      buildService(repository).service.create(context, {
        email: "member@example.com",
        role: "member",
      }),
    ).rejects.toMatchObject({ status: 409, code: "ALREADY_MEMBER" });

    vi.mocked(repository.findPendingByEmail).mockResolvedValueOnce(invitation());
    await expect(
      buildService(repository).service.create(context, {
        email: "invitee@example.com",
        role: "member",
      }),
    ).rejects.toMatchObject({ status: 409, code: "INVITATION_PENDING" });
  });

  it("maps unique constraint races to a pending invitation conflict", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.create).mockRejectedValueOnce(
      Object.assign(new Error("unique"), { code: "P2002" }),
    );

    await expect(
      buildService(repository).service.create(context, {
        email: "invitee@example.com",
        role: "member",
      }),
    ).rejects.toMatchObject({ status: 409, code: "INVITATION_PENDING" });
  });

  it("rolls back the invitation when email delivery fails", async () => {
    const { repository } = fakeRepository();
    const { service } = buildService(repository, fakeMailer(true));

    await expect(
      service.create(context, { email: "invitee@example.com", role: "member" }),
    ).rejects.toMatchObject({ status: 502, code: "EMAIL_DELIVERY_FAILED" });
    expect(repository.deleteById).toHaveBeenCalledWith("invitation-1");
  });

  it("blocks admin role escalation and non-managers", async () => {
    const { repository } = fakeRepository();

    await expect(
      buildService(repository).service.create(
        { ...context, role: "admin" },
        { email: "invitee@example.com", role: "owner" },
      ),
    ).rejects.toMatchObject({ status: 403, code: "ROLE_ASSIGNMENT_FORBIDDEN" });

    await expect(
      buildService(repository).service.create(
        { ...context, role: "member" },
        { email: "invitee@example.com", role: "viewer" },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("reads invitation details without exposing the token hash", async () => {
    const { repository } = fakeRepository();
    const { service } = buildService(repository);

    await expect(service.getDetails("invite-token")).resolves.toEqual({
      email: "invitee@example.com",
      role: "member",
      organizationName: "Acme",
      organizationSlug: "acme",
      expiresAt: expect.any(Date),
      status: "pending",
      hasAccount: false,
    });

    vi.mocked(repository.findUserByEmail).mockResolvedValueOnce({
      id: "user-1",
      email: "invitee@example.com",
      deletedAt: null,
    });
    await expect(service.getDetails("invite-token")).resolves.toMatchObject({ hasAccount: true });
  });

  it("returns 404 for unknown tokens and deleted organizations", async () => {
    const { service } = buildService(fakeRepository(null).repository);

    await expect(service.getDetails("invite-token")).rejects.toMatchObject({ status: 404 });

    const { repository } = fakeRepository();
    vi.mocked(repository.findByTokenHash).mockResolvedValueOnce(
      withOrganization(invitation(), new Date()),
    );
    await expect(buildService(repository).service.getDetails("invite-token")).rejects.toMatchObject(
      {
        status: 404,
      },
    );
  });

  it("requires sign-in for existing accounts", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.findUserByEmail).mockResolvedValueOnce({
      id: "user-invitee",
      email: "invitee@example.com",
      deletedAt: null,
    });

    await expect(
      buildService(repository).service.accept("invite-token", null, {}),
    ).rejects.toMatchObject({ status: 401, code: "SIGN_IN_REQUIRED" });
  });

  it("rejects acceptance for a different email", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.findUserByEmail).mockResolvedValueOnce({
      id: "user-invitee",
      email: "invitee@example.com",
      deletedAt: null,
    });
    vi.mocked(repository.findUserById).mockResolvedValueOnce({
      id: "user-other",
      email: "other@example.com",
      deletedAt: null,
    });

    await expect(
      buildService(repository).service.accept("invite-token", "user-other", {}),
    ).rejects.toMatchObject({ status: 403, code: "INVITATION_EMAIL_MISMATCH" });
  });

  it("accepts an invitation for an existing signed-in account", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.findUserByEmail).mockResolvedValueOnce({
      id: "user-invitee",
      email: "invitee@example.com",
      deletedAt: null,
    });
    vi.mocked(repository.findUserById).mockResolvedValueOnce({
      id: "user-invitee",
      email: "invitee@example.com",
      deletedAt: null,
    });

    await expect(
      buildService(repository).service.accept("invite-token", "user-invitee", {}),
    ).resolves.toMatchObject({ membershipId: "membership-invitee", role: "member" });
    expect(repository.acceptForExistingUser).toHaveBeenCalled();
  });

  it("rejects disabled accounts and races on single use", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.findUserByEmail).mockResolvedValueOnce({
      id: "user-invitee",
      email: "invitee@example.com",
      deletedAt: new Date(),
    });

    await expect(
      buildService(repository).service.accept("invite-token", null, {}),
    ).rejects.toMatchObject({ status: 403, code: "ACCOUNT_DISABLED" });

    const second = fakeRepository();
    vi.mocked(second.repository.acceptForNewUser).mockResolvedValueOnce(null);
    await expect(
      buildService(second.repository).service.accept("invite-token", null, {
        password: "correct horse battery staple",
      }),
    ).rejects.toMatchObject({ status: 410, code: "INVITATION_ALREADY_ACCEPTED" });
  });

  it("requires a password to create an account and accepts it once", async () => {
    const { repository } = fakeRepository();
    const { service } = buildService(repository);

    await expect(service.accept("invite-token", null, {})).rejects.toMatchObject({
      status: 400,
      code: "ACCOUNT_SETUP_REQUIRED",
    });

    await expect(
      service.accept("invite-token", null, {
        name: "Invitee",
        password: "correct horse battery staple",
      }),
    ).resolves.toMatchObject({ email: "invitee@example.com", role: "member" });
    expect(repository.acceptForNewUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: "invitee@example.com", name: "Invitee" }),
    );
  });

  it("lists pending invitations for admins and blocks other roles", async () => {
    const { repository } = fakeRepository();
    const { service } = buildService(repository);

    await expect(service.list(context)).resolves.toHaveLength(1);
    await expect(service.list({ ...context, role: "member" })).rejects.toMatchObject({
      status: 403,
    });
  });

  it("revokes invitations idempotently", async () => {
    const { repository } = fakeRepository();
    const { service } = buildService(repository);

    await expect(service.revoke(context, "invitation-1")).resolves.toBeUndefined();
    expect(repository.revoke).toHaveBeenCalledWith(tenant, "invitation-1", now);

    await expect(service.revoke(context, "invitation-1")).resolves.toBeUndefined();
  });

  it("rejects revoking accepted invitations and unknown ids", async () => {
    const { repository } = fakeRepository();
    vi.mocked(repository.findById).mockResolvedValueOnce(invitation({ acceptedAt: now }));

    await expect(
      buildService(repository).service.revoke(context, "invitation-1"),
    ).rejects.toMatchObject({ status: 409, code: "INVITATION_ALREADY_ACCEPTED" });

    await expect(buildService(repository).service.revoke(context, "missing")).rejects.toMatchObject(
      { status: 404 },
    );
  });

  it("blocks members from revoking invitations", async () => {
    const { repository } = fakeRepository();

    await expect(
      buildService(repository).service.revoke({ ...context, role: "member" }, "invitation-1"),
    ).rejects.toMatchObject({ status: 403 });
  });
});
