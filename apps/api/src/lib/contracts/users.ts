import { z } from "../zod.js";

export const USER_LOCALES = ["id", "en"] as const;
export const THEME_VALUES = ["light", "dark", "system"] as const;

export type UserLocale = (typeof USER_LOCALES)[number];
export type ThemeValue = (typeof THEME_VALUES)[number];

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());

    return true;
  } catch {
    return false;
  }
}

export const userLocaleSchema = z.enum(USER_LOCALES);
export const themeSchema = z.enum(THEME_VALUES);
export const timezoneSchema = z
  .string()
  .trim()
  .min(1, "Timezone is required.")
  .max(64, "Timezone must be at most 64 characters.")
  .refine(isValidTimeZone, "Use a valid IANA timezone, for example Asia/Jakarta.");

export const userPreferencesSchema = z.object({
  theme: themeSchema,
  locale: userLocaleSchema,
});

export const userProfileSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string().nullable(),
  locale: userLocaleSchema,
  timezone: z.string(),
  emailVerifiedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  preferences: userPreferencesSchema,
});

export const userProfileResponseSchema = z.object({
  user: userProfileSchema,
});

export const updateUserProfileRequestSchema = z
  .object({
    name: z.string().trim().max(120, "Name must be at most 120 characters.").nullable().optional(),
    locale: userLocaleSchema.optional(),
    timezone: timezoneSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one profile field to update.",
  });

export const updateUserPreferencesRequestSchema = z
  .object({
    theme: themeSchema.optional(),
    locale: userLocaleSchema.optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide theme or locale to update.",
  });

export type UpdateUserProfileRequest = z.infer<typeof updateUserProfileRequestSchema>;
export type UpdateUserPreferencesRequest = z.infer<typeof updateUserPreferencesRequestSchema>;
