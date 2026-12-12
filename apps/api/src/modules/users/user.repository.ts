import { prisma } from "../../lib/prisma.js";

import type { ThemeValue, UserLocale } from "../../lib/contracts/users.js";
import type { ThemePreference } from "@prisma/client";

export interface UserPreferenceRecord {
  theme: ThemePreference;
  locale: string;
}

export interface UserProfileRecord {
  id: string;
  email: string;
  name: string | null;
  locale: string;
  timezone: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  preference: UserPreferenceRecord | null;
}

export interface UpdateUserProfileRecordInput {
  name?: string | null;
  locale?: UserLocale;
  timezone?: string;
}

export interface UpdateUserPreferenceRecordInput {
  theme?: ThemeValue;
  locale?: UserLocale;
}

export interface UserServiceRepository {
  findById(userId: string): Promise<UserProfileRecord | null>;
  ensurePreference(userId: string, locale: string): Promise<UserPreferenceRecord>;
  updateProfile(userId: string, input: UpdateUserProfileRecordInput): Promise<UserProfileRecord>;
  updatePreferences(
    userId: string,
    input: UpdateUserPreferenceRecordInput,
  ): Promise<UserProfileRecord>;
}

const userSelect = {
  id: true,
  email: true,
  name: true,
  locale: true,
  timezone: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  preference: { select: { theme: true, locale: true } },
} as const;

export const userServiceRepository: UserServiceRepository = {
  findById(userId) {
    return prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: userSelect,
    });
  },

  async ensurePreference(userId, locale) {
    return prisma.userPreference.upsert({
      where: { userId },
      create: { userId, locale, theme: "system" },
      update: {},
      select: { theme: true, locale: true },
    });
  },

  async updateProfile(userId, input) {
    return prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: { id: userId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.locale !== undefined ? { locale: input.locale } : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        },
      });

      if (input.locale !== undefined) {
        await transaction.userPreference.upsert({
          where: { userId },
          create: { userId, locale: input.locale, theme: "system" },
          update: { locale: input.locale },
        });
      }

      return transaction.user.findFirstOrThrow({
        where: { id: userId },
        select: userSelect,
      });
    });
  },

  async updatePreferences(userId, input) {
    return prisma.$transaction(async (transaction) => {
      if (input.locale !== undefined) {
        await transaction.user.update({
          where: { id: userId },
          data: { locale: input.locale },
        });
      }

      await transaction.userPreference.upsert({
        where: { userId },
        create: {
          userId,
          theme: input.theme ?? "system",
          locale: input.locale ?? "id",
        },
        update: {
          ...(input.theme !== undefined ? { theme: input.theme } : {}),
          ...(input.locale !== undefined ? { locale: input.locale } : {}),
        },
      });

      return transaction.user.findFirstOrThrow({
        where: { id: userId },
        select: userSelect,
      });
    });
  },
};
