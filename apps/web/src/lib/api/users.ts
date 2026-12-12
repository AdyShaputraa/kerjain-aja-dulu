import { authenticatedRequest } from "@/lib/api/workspace";

export type ThemePreference = "light" | "dark" | "system";
export type UserLocale = "id" | "en";

export interface UserPreferences {
  theme: ThemePreference;
  locale: UserLocale;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  locale: UserLocale;
  timezone: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  preferences: UserPreferences;
}

export interface UpdateUserProfileInput {
  name?: string | null;
  locale?: UserLocale;
  timezone?: string;
}

export interface UpdateUserPreferencesInput {
  theme?: ThemePreference;
  locale?: UserLocale;
}

export function fetchUserProfile(organizationId: string): Promise<UserProfile> {
  return authenticatedRequest<{ user: UserProfile }>(organizationId, "/api/v1/users/me").then(
    (response) => response.user,
  );
}

export function updateUserProfile(
  organizationId: string,
  input: UpdateUserProfileInput,
): Promise<UserProfile> {
  return authenticatedRequest<{ user: UserProfile }>(organizationId, "/api/v1/users/me", {
    method: "PATCH",
    body: input,
  }).then((response) => response.user);
}

export function updateUserPreferences(
  organizationId: string,
  input: UpdateUserPreferencesInput,
): Promise<UserProfile> {
  return authenticatedRequest<{ user: UserProfile }>(
    organizationId,
    "/api/v1/users/me/preferences",
    {
      method: "PATCH",
      body: input,
    },
  ).then((response) => response.user);
}
