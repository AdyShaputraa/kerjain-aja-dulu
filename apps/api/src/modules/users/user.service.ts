import { AppError } from "../../lib/app-error.js";

import type {
  UpdateUserPreferencesRequest,
  UpdateUserProfileRequest,
  UserLocale,
} from "../../lib/contracts/users.js";
import type { UserProfileRecord, UserServiceRepository } from "./user.repository.js";

export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  locale: UserLocale;
  timezone: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  preferences: {
    theme: "light" | "dark" | "system";
    locale: UserLocale;
  };
}

export interface UserServiceDeps {
  repository: UserServiceRepository;
}

export interface UserService {
  getProfile(userId: string): Promise<UserProfile>;
  updateProfile(userId: string, input: UpdateUserProfileRequest): Promise<UserProfile>;
  updatePreferences(userId: string, input: UpdateUserPreferencesRequest): Promise<UserProfile>;
}

function normalizedLocale(value: string): UserLocale {
  return value === "en" ? "en" : "id";
}

function notFound(): AppError {
  return new AppError(404, "Not Found", "The user profile was not found.");
}

export function toUserProfile(record: UserProfileRecord): UserProfile {
  const locale = normalizedLocale(record.locale);

  return {
    id: record.id,
    email: record.email,
    name: record.name,
    locale,
    timezone: record.timezone,
    emailVerifiedAt: record.emailVerifiedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    preferences: {
      theme: record.preference?.theme ?? "system",
      locale: normalizedLocale(record.preference?.locale ?? locale),
    },
  };
}

export function createUserService(deps: UserServiceDeps): UserService {
  async function requireProfile(userId: string): Promise<UserProfileRecord> {
    const user = await deps.repository.findById(userId);

    if (user === null) {
      throw notFound();
    }

    return user;
  }

  return {
    async getProfile(userId) {
      const user = await requireProfile(userId);
      const preference =
        user.preference ?? (await deps.repository.ensurePreference(userId, user.locale));

      return toUserProfile({ ...user, preference });
    },

    async updateProfile(userId, input) {
      await requireProfile(userId);

      const user = await deps.repository.updateProfile(userId, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      });
      const preference =
        user.preference ?? (await deps.repository.ensurePreference(userId, user.locale));

      return toUserProfile({ ...user, preference });
    },

    async updatePreferences(userId, input) {
      await requireProfile(userId);

      const user = await deps.repository.updatePreferences(userId, {
        ...(input.theme !== undefined ? { theme: input.theme } : {}),
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
      });
      const preference =
        user.preference ?? (await deps.repository.ensurePreference(userId, user.locale));

      return toUserProfile({ ...user, preference });
    },
  };
}
