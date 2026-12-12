import { describe, expect, it, vi } from "vitest";

import { createUserService, toUserProfile } from "../src/modules/users/user.service";

import type {
  UserProfileRecord,
  UserServiceRepository,
} from "../src/modules/users/user.repository";

const userId = "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";
const now = new Date("2026-12-13T08:00:00.000Z");

function record(overrides: Partial<UserProfileRecord> = {}): UserProfileRecord {
  return {
    id: userId,
    email: "andi@example.com",
    name: "Andi",
    locale: "id",
    timezone: "Asia/Jakarta",
    emailVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
    preference: { theme: "system", locale: "id" },
    ...overrides,
  };
}

function createRepository(overrides: Partial<UserServiceRepository> = {}): UserServiceRepository {
  return {
    findById: vi.fn(async () => record()),
    ensurePreference: vi.fn(async () => ({ theme: "system" as const, locale: "id" })),
    updateProfile: vi.fn(async (_userId, input) =>
      record({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        preference: {
          theme: "system",
          locale: input.locale ?? "id",
        },
      }),
    ),
    updatePreferences: vi.fn(async (_userId, input) =>
      record({
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        preference: {
          theme: input.theme ?? "system",
          locale: input.locale ?? "id",
        },
      }),
    ),
    ...overrides,
  };
}

function createService(repository = createRepository()) {
  return createUserService({ repository });
}

describe("user profile service", () => {
  it("returns the profile and creates default preferences on first read", async () => {
    const repository = createRepository({
      findById: vi.fn(async () => record({ preference: null })),
    });
    const service = createService(repository);

    const profile = await service.getProfile(userId);

    expect(repository.ensurePreference).toHaveBeenCalledWith(userId, "id");
    expect(profile.preferences).toEqual({ theme: "system", locale: "id" });
  });

  it("normalizes an unknown stored locale to Indonesian", () => {
    const profile = toUserProfile(record({ locale: "fr", preference: null }));

    expect(profile.locale).toBe("id");
    expect(profile.preferences.theme).toBe("system");
  });

  it("returns 404 for a missing or deleted user", async () => {
    const service = createService(createRepository({ findById: vi.fn(async () => null) }));

    await expect(service.getProfile(userId)).rejects.toMatchObject({ status: 404 });
    await expect(service.updateProfile(userId, { name: "X" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.updatePreferences(userId, { theme: "dark" })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("updates name, locale, and timezone", async () => {
    const repository = createRepository();
    const service = createService(repository);

    const profile = await service.updateProfile(userId, {
      name: "Andi Baru",
      locale: "en",
      timezone: "America/New_York",
    });

    expect(repository.updateProfile).toHaveBeenCalledWith(userId, {
      name: "Andi Baru",
      locale: "en",
      timezone: "America/New_York",
    });
    expect(profile.name).toBe("Andi Baru");
    expect(profile.locale).toBe("en");
    expect(profile.preferences.locale).toBe("en");
    expect(profile.timezone).toBe("America/New_York");
  });

  it("supports clearing the display name", async () => {
    const service = createService();

    const profile = await service.updateProfile(userId, { name: null });

    expect(profile.name).toBeNull();
  });

  it("updates theme and locale preferences", async () => {
    const repository = createRepository();
    const service = createService(repository);

    const profile = await service.updatePreferences(userId, {
      theme: "dark",
      locale: "en",
    });

    expect(repository.updatePreferences).toHaveBeenCalledWith(userId, {
      theme: "dark",
      locale: "en",
    });
    expect(profile.preferences).toEqual({ theme: "dark", locale: "en" });
    expect(profile.locale).toBe("en");
  });

  it("creates preferences after an update when the row was missing", async () => {
    const repository = createRepository({
      updatePreferences: vi.fn(async () => record({ preference: null })),
    });
    const service = createService(repository);

    const profile = await service.updatePreferences(userId, { theme: "light" });

    expect(repository.ensurePreference).toHaveBeenCalledWith(userId, "id");
    expect(profile.preferences.theme).toBe("system");
  });
});
